import React, { useMemo, useRef, useState } from 'react';
import { Download, Eye, EyeOff, Maximize2, RotateCcw, ZoomIn, ZoomOut, Image as ImageIcon } from 'lucide-react';
import { ConceptBundle, DiagramNode } from '../types/concept';

interface ImageExplainerProps {
  concept: ConceptBundle;
}

const TONE_PALETTE: Record<
  DiagramNode['tone'],
  { fill: string; stroke: string; text: string; subtext: string; badge: string }
> = {
  primary: {
    fill: '#EFF6FF',
    stroke: '#0284C7',
    text: '#0F172A',
    subtext: '#0369A1',
    badge: 'Core Element',
  },
  secondary: {
    fill: '#ECFDF5',
    stroke: '#059669',
    text: '#0F172A',
    subtext: '#047857',
    badge: 'Process Stage',
  },
  accent: {
    fill: '#FFFBEB',
    stroke: '#D97706',
    text: '#0F172A',
    subtext: '#B45309',
    badge: 'Energy / Output',
  },
  neutral: {
    fill: '#F8FAFC',
    stroke: '#475569',
    text: '#0F172A',
    subtext: '#475569',
    badge: 'Context',
  },
};

export const ImageExplainer: React.FC<ImageExplainerProps> = ({ concept }) => {
  const { diagram, heroImage, topic } = concept;
  const [selectedNodeId, setSelectedNodeId] = useState<string>(diagram.nodes[0]?.id ?? '');
  const [showLabels, setShowLabels] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [viewMode, setViewMode] = useState<'diagram' | 'illustration'>('diagram');
  const [imgError, setImgError] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const selectedNode = useMemo(
    () => diagram.nodes.find((n) => n.id === selectedNodeId) ?? diagram.nodes[0],
    [diagram.nodes, selectedNodeId]
  );

  const nodeMap = useMemo(() => {
    const map = new Map<string, DiagramNode>();
    diagram.nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [diagram.nodes]);

  const relatedConnections = useMemo(() => {
    if (!selectedNode) return [];
    return diagram.connections.filter(
      (c) => c.from === selectedNode.id || c.to === selectedNode.id
    );
  }, [diagram.connections, selectedNode]);

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgContent = serializer.serializeToString(svgRef.current);
    const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-diagram.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">{diagram.title}</h2>
          <p className="mt-1 text-sm text-slate-600">{diagram.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {heroImage && (
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode('diagram')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'diagram'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Interactive Diagram
              </button>
              <button
                type="button"
                onClick={() => setViewMode('illustration')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'illustration'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Concept Artwork
              </button>
            </div>
          )}

          {viewMode === 'diagram' && (
            <>
              <button
                type="button"
                onClick={() => setShowLabels((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {showLabels ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{showLabels ? 'Hide Edge Labels' : 'Show Edge Labels'}</span>
              </button>

              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                <button
                  type="button"
                  aria-label="Zoom out diagram"
                  onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.1).toFixed(2))))}
                  className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-l-lg"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="px-2 text-xs font-mono tabular-nums text-slate-700">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="Zoom in diagram"
                  onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                  className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Reset diagram zoom"
                  onClick={() => setZoom(1)}
                  className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-r-lg border-l border-slate-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleDownloadSvg}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download SVG</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
          {viewMode === 'illustration' && heroImage ? (
            <div className="relative bg-slate-50">
              {!imgError ? (
                <img
                  src={heroImage}
                  alt={`${topic} scientific illustration`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full max-h-[520px] object-contain mx-auto"
                />
              ) : (
                <div className="flex h-80 flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-sky-50 p-6 text-center">
                  <ImageIcon className="h-10 w-10 text-sky-600 mb-3" />
                  <p className="font-display text-lg font-semibold text-slate-900">{topic}</p>
                  <p className="text-sm text-slate-600 mt-1">Switch to Interactive Diagram to inspect components.</p>
                </div>
              )}
              <div className="border-t border-slate-200 bg-white px-5 py-3 text-xs text-slate-600 flex items-center justify-between gap-4">
                <span>Editorial visual plate for {topic}</span>
                <button
                  type="button"
                  onClick={() => setViewMode('diagram')}
                  className="inline-flex items-center gap-1 font-medium text-sky-700 hover:text-sky-800"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Open Interactive Vector Map</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="relative overflow-auto bg-[#F8FAFC]">
              <div
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'center center',
                  transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
                className="w-full"
              >
                <svg
                  ref={svgRef}
                  viewBox="0 0 900 500"
                  role="img"
                  aria-label={`Interactive diagram for ${topic}`}
                  className="w-full h-auto block select-none"
                >
                  <defs>
                    <pattern id="clarify-grid" width="36" height="36" patternUnits="userSpaceOnUse">
                      <path d="M 36 0 L 0 0 0 36" fill="none" stroke="#E2E8F0" strokeWidth="0.8" />
                    </pattern>
                    <marker
                      id="arrow-default"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
                    </marker>
                    <marker
                      id="arrow-active"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284C7" />
                    </marker>
                  </defs>

                  <rect width="900" height="500" fill="#F8FAFC" />
                  <rect width="900" height="500" fill="url(#clarify-grid)" />

                  {/* Connections */}
                  {diagram.connections.map((conn, idx) => {
                    const source = nodeMap.get(conn.from);
                    const target = nodeMap.get(conn.to);
                    if (!source || !target) return null;

                    const x1 = (source.x / 100) * 900;
                    const y1 = (source.y / 100) * 500;
                    const x2 = (target.x / 100) * 900;
                    const y2 = (target.y / 100) * 500;

                    const dx = x2 - x1;
                    const dy = y2 - y1;
                    const dist = Math.hypot(dx, dy) || 1;
                    const padStart = 58;
                    const padEnd = 62;

                    const sx = x1 + (dx / dist) * Math.min(padStart, dist * 0.3);
                    const sy = y1 + (dy / dist) * Math.min(padStart, dist * 0.3);
                    const ex = x2 - (dx / dist) * Math.min(padEnd, dist * 0.3);
                    const ey = y2 - (dy / dist) * Math.min(padEnd, dist * 0.3);

                    const mx = (sx + ex) / 2;
                    const my = (sy + ey) / 2;
                    const curveOffset = Math.abs(dy) < 20 && idx % 2 === 1 ? -28 : 0;
                    const cx = mx;
                    const cy = my + curveOffset;

                    const isHighlighted =
                      selectedNode && (conn.from === selectedNode.id || conn.to === selectedNode.id);

                    const pathD = `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`;

                    return (
                      <g key={`${conn.from}-${conn.to}-${idx}`}>
                        <path
                          d={pathD}
                          fill="none"
                          stroke={isHighlighted ? '#0284C7' : '#94A3B8'}
                          strokeWidth={isHighlighted ? 2.5 : 1.75}
                          strokeDasharray={conn.animated ? 'none' : '5 4'}
                          markerEnd={isHighlighted ? 'url(#arrow-active)' : 'url(#arrow-default)'}
                        />
                        {conn.animated && (
                          <circle r="3.5" fill={isHighlighted ? '#0284C7' : '#38BDF8'}>
                            <animateMotion dur="2.6s" repeatCount="indefinite" path={pathD} />
                          </circle>
                        )}
                        {showLabels && conn.label && (
                          <g transform={`translate(${cx}, ${cy - 8})`}>
                            <rect
                              x={-Math.max(42, conn.label.length * 3.6)}
                              y="-11"
                              width={Math.max(84, conn.label.length * 7.2)}
                              height="20"
                              rx="4"
                              fill="#FFFFFF"
                              stroke={isHighlighted ? '#BAE6FD' : '#E2E8F0'}
                              strokeWidth="1"
                            />
                            <text
                              textAnchor="middle"
                              dominantBaseline="middle"
                              y="-1"
                              fill={isHighlighted ? '#0369A1' : '#475569'}
                              fontSize="11"
                              fontFamily="Plus Jakarta Sans, sans-serif"
                              fontWeight="600"
                            >
                              {conn.label}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Nodes */}
                  {diagram.nodes.map((node) => {
                    const cx = (node.x / 100) * 900;
                    const cy = (node.y / 100) * 500;
                    const palette = TONE_PALETTE[node.tone] ?? TONE_PALETTE.primary;
                    const isSelected = selectedNode?.id === node.id;

                    return (
                      <g
                        key={node.id}
                        transform={`translate(${cx}, ${cy})`}
                        onClick={() => setSelectedNodeId(node.id)}
                        className="cursor-pointer"
                        role="button"
                        tabIndex={0}
                        aria-label={`${node.label}: ${node.sublabel}`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedNodeId(node.id);
                          }
                        }}
                      >
                        {isSelected && (
                          <rect
                            x="-86"
                            y="-42"
                            width="172"
                            height="84"
                            rx="14"
                            fill="none"
                            stroke="#0284C7"
                            strokeWidth="2"
                            strokeDasharray="4 3"
                          />
                        )}

                        {node.shape === 'circle' ? (
                          <ellipse
                            rx="74"
                            ry="34"
                            fill={palette.fill}
                            stroke={palette.stroke}
                            strokeWidth={isSelected ? 2.5 : 1.75}
                          />
                        ) : node.shape === 'hex' ? (
                          <polygon
                            points="-76,0 -58,-34 58,-34 76,0 58,34 -58,34"
                            fill={palette.fill}
                            stroke={palette.stroke}
                            strokeWidth={isSelected ? 2.5 : 1.75}
                          />
                        ) : (
                          <rect
                            x="-78"
                            y="-34"
                            width="156"
                            height="68"
                            rx="10"
                            fill={palette.fill}
                            stroke={palette.stroke}
                            strokeWidth={isSelected ? 2.5 : 1.75}
                          />
                        )}

                        <text
                          textAnchor="middle"
                          y="-6"
                          fill={palette.text}
                          fontSize="13.5"
                          fontWeight="700"
                          fontFamily="Bricolage Grotesque, sans-serif"
                        >
                          {node.label.length > 20 ? `${node.label.slice(0, 18)}…` : node.label}
                        </text>
                        <text
                          textAnchor="middle"
                          y="14"
                          fill={palette.subtext}
                          fontSize="11"
                          fontWeight="500"
                          fontFamily="Plus Jakarta Sans, sans-serif"
                        >
                          {node.sublabel.length > 24 ? `${node.sublabel.slice(0, 22)}…` : node.sublabel}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="border-t border-slate-200 bg-white px-5 py-3 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>{diagram.legendNote}</span>
                <span className="font-mono text-slate-500">Click any node to inspect</span>
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-4 space-y-4">
          {selectedNode && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span>{TONE_PALETTE[selectedNode.tone]?.badge ?? 'Component'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Node {diagram.nodes.findIndex((n) => n.id === selectedNode.id) + 1} of {diagram.nodes.length}
                </span>
              </div>

              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900">
                  {selectedNode.label}
                </h3>
                <p className="mt-0.5 text-sm font-medium text-sky-700">{selectedNode.sublabel}</p>
              </div>

              <p className="text-sm leading-relaxed text-slate-700">{selectedNode.detail}</p>

              {relatedConnections.length > 0 && (
                <div className="border-t border-slate-100 pt-4 space-y-2">
                  <h4 className="text-xs font-semibold text-slate-500">Connected Pathways</h4>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {relatedConnections.map((conn, idx) => {
                      const fromNode = nodeMap.get(conn.from);
                      const toNode = nodeMap.get(conn.to);
                      return (
                        <li key={idx} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-0">
                          <span className="font-medium text-slate-800">
                            {fromNode?.label} → {toNode?.label}
                          </span>
                          <span className="font-mono text-slate-500">{conn.label}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h4 className="text-xs font-semibold text-slate-500">All Diagram Components</h4>
            <div className="space-y-1.5">
              {diagram.nodes.map((node, index) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => {
                    setSelectedNodeId(node.id);
                    setViewMode('diagram');
                  }}
                  className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                    selectedNode?.id === node.id
                      ? 'bg-sky-50 text-sky-900 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">
                    <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                      0{index + 1}.
                    </span>
                    {node.label}
                  </span>
                  <span className="text-xs text-slate-500 truncate max-w-[110px]">
                    {node.sublabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
