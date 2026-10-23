import AppKit
import Foundation
import Vision

struct OcrPage: Codable {
  let imagePath: String
  let lines: [String]
  let text: String
  let layoutLines: [OcrLine]
}

struct OcrRect: Codable { let x: Double; let y: Double; let width: Double; let height: Double }
struct OcrLine: Codable { let text: String; let confidence: Float; let rect: OcrRect }

func recognizeLines(in image: CGImage, layoutTile: Bool = false) throws -> [VNRecognizedTextObservation] {
  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.usesLanguageCorrection = !layoutTile
  request.recognitionLanguages = layoutTile ? ["en-US"] : ["zh-Hans", "en-US"]
  try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
  return request.results ?? []
}

func recognizeText(at path: String, includeTiles: Bool) throws -> OcrPage {
  guard let image = NSImage(contentsOfFile: path) else {
    throw NSError(domain: "ocr-page-images", code: 1, userInfo: [
      NSLocalizedDescriptionKey: "IMAGE_READ_FAILED:\(path)",
    ])
  }

  var proposedRect = CGRect(origin: .zero, size: image.size)
  guard let cgImage = image.cgImage(forProposedRect: &proposedRect, context: nil, hints: nil) else {
    throw NSError(domain: "ocr-page-images", code: 2, userInfo: [
      NSLocalizedDescriptionKey: "CGIMAGE_CONVERSION_FAILED:\(path)",
    ])
  }

  let observations = try recognizeLines(in: cgImage).sorted { left, right in
    let verticalDistance = abs(left.boundingBox.midY - right.boundingBox.midY)
    if verticalDistance > 0.008 {
      return left.boundingBox.midY > right.boundingBox.midY
    }
    return left.boundingBox.minX < right.boundingBox.minX
  }
  let lines = observations.compactMap { $0.topCandidates(1).first?.string }
  var layoutLines = observations.compactMap { observation -> OcrLine? in
    guard let candidate = observation.topCandidates(1).first else { return nil }
    let box = observation.boundingBox
    return OcrLine(text: candidate.string, confidence: candidate.confidence,
      rect: OcrRect(x: box.minX, y: 1 - box.maxY, width: box.width, height: box.height))
  }
  // The optional photo-layout path inspects overlapping tiles as well. Small
  // fractions and overwritten stems can be missed in a full-page OCR pass.
  if includeTiles {
    let width = Double(cgImage.width), height = Double(cgImage.height)
    for y in [0.10, 0.26, 0.42, 0.58, 0.74] {
      for (x, tileWidth) in [(0.08, 0.45), (0.50, 0.45), (0.20, 0.18), (0.32, 0.18), (0.62, 0.18), (0.74, 0.18)] {
        let crop = CGRect(x: floor(x * width), y: floor(y * height),
          width: floor(min(tileWidth, 1 - x) * width), height: floor(min(0.25, 1 - y) * height))
        guard let tile = cgImage.cropping(to: crop) else { continue }
        for observation in try recognizeLines(in: tile, layoutTile: true) {
          guard let candidate = observation.topCandidates(1).first else { continue }
          let box = observation.boundingBox
          let rect = OcrRect(x: (crop.minX + box.minX * crop.width) / width,
            y: (crop.minY + (1 - box.maxY) * crop.height) / height,
            width: box.width * crop.width / width, height: box.height * crop.height / height)
          let duplicate = layoutLines.contains { known in
            let intersection = max(0, min(known.rect.x + known.rect.width, rect.x + rect.width) - max(known.rect.x, rect.x))
              * max(0, min(known.rect.y + known.rect.height, rect.y + rect.height) - max(known.rect.y, rect.y))
            return intersection >= rect.width * rect.height * 0.98
          }
          if !duplicate { layoutLines.append(OcrLine(text: candidate.string, confidence: candidate.confidence, rect: rect)) }
        }
      }
    }
  }
  return OcrPage(imagePath: path, lines: lines, text: lines.joined(separator: "\n"), layoutLines: layoutLines)
}

let includeTiles = CommandLine.arguments.contains("--layout")
let imagePaths = Array(CommandLine.arguments.dropFirst()).filter { $0 != "--layout" }
guard !imagePaths.isEmpty else {
  FileHandle.standardError.write(Data("Usage: swift ocr-page-images.swift <image> [...image]\n".utf8))
  exit(2)
}

let encoder = JSONEncoder()
encoder.outputFormatting = [.prettyPrinted, .sortedKeys]

do {
  let pages = try imagePaths.map { try recognizeText(at: $0, includeTiles: includeTiles) }
  let data = try encoder.encode(pages)
  FileHandle.standardOutput.write(data)
  FileHandle.standardOutput.write(Data("\n".utf8))
} catch {
  FileHandle.standardError.write(Data("\(error.localizedDescription)\n".utf8))
  exit(1)
}
