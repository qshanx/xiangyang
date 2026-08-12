import AppKit
import Foundation
import Vision

struct OcrPage: Codable {
  let imagePath: String
  let lines: [String]
  let text: String
}

func recognizeText(at path: String) throws -> OcrPage {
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

  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.usesLanguageCorrection = true
  request.recognitionLanguages = ["zh-Hans", "en-US"]

  let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
  try handler.perform([request])

  let observations = (request.results ?? []).sorted { left, right in
    let verticalDistance = abs(left.boundingBox.midY - right.boundingBox.midY)
    if verticalDistance > 0.008 {
      return left.boundingBox.midY > right.boundingBox.midY
    }
    return left.boundingBox.minX < right.boundingBox.minX
  }
  let lines = observations.compactMap { $0.topCandidates(1).first?.string }
  return OcrPage(imagePath: path, lines: lines, text: lines.joined(separator: "\n"))
}

let imagePaths = Array(CommandLine.arguments.dropFirst())
guard !imagePaths.isEmpty else {
  FileHandle.standardError.write(Data("Usage: swift ocr-page-images.swift <image> [...image]\n".utf8))
  exit(2)
}

let encoder = JSONEncoder()
encoder.outputFormatting = [.prettyPrinted, .sortedKeys]

do {
  let pages = try imagePaths.map(recognizeText)
  let data = try encoder.encode(pages)
  FileHandle.standardOutput.write(data)
  FileHandle.standardOutput.write(Data("\n".utf8))
} catch {
  FileHandle.standardError.write(Data("\(error.localizedDescription)\n".utf8))
  exit(1)
}
