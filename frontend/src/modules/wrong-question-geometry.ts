export type GeometryDiagram = {
  type: 'geometry'
  points: Array<{ id: string; label: string; x: number; y: number; labelPosition?: 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw' }>
  segments: Array<{ from: string; to: string; style?: 'solid' | 'dashed' }>
  parallelGroups?: Array<Array<{ from: string; to: string }>>
  equalGroups?: Array<Array<{ from: string; to: string }>>
  midpoints?: Array<{ point: string; on: { from: string; to: string } }>
}

export function geometrySegmentLabel(segment: { from: string; to: string }) { return `${segment.from}${segment.to}` }
