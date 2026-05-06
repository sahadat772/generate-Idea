import React, { useState, useCallback, useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Node,
  Edge,
  Panel,
} from '@xyflow/react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowUpRight, 
  ArrowDownRight, 
  AlertTriangle, 
  CheckCircle2, 
  Clock,
  X,
  Sparkles,
  RefreshCw,
  Database,
  Code,
  Paintbrush,
  Globe,
  Cpu,
  Layers,
  Server,
  Pencil,
  Trash2
} from 'lucide-react';
import { Handle, Position } from '@xyflow/react';
import { cn } from '../lib/utils';
import '@xyflow/react/dist/style.css';

const CustomNode = ({ data, style }: any) => {
  const roleLower = (data.role as string || '').toLowerCase();
  const priority = (data.priority as string || 'med').toLowerCase();
  
  let Icon = Globe;
  if (roleLower.includes('db') || roleLower.includes('database') || roleLower.includes('storage') || roleLower.includes('data')) {
    Icon = Database;
  } else if (roleLower.includes('server') || roleLower.includes('backend') || roleLower.includes('api')) {
    Icon = Code;
  } else if (roleLower.includes('ui') || roleLower.includes('frontend') || roleLower.includes('view') || roleLower.includes('page') || roleLower.includes('client')) {
    Icon = Paintbrush;
  } else if (roleLower.includes('auth') || roleLower.includes('security')) {
    Icon = Server;
  } else if (roleLower.includes('logic') || roleLower.includes('compute') || roleLower.includes('worker')) {
    Icon = Cpu;
  } else if (roleLower.includes('asset') || roleLower.includes('image') || roleLower.includes('file')) {
    Icon = Layers;
  }

  const priorityStyles = {
    high: {
      borderWidth: '2.5px',
      boxShadow: '0 0 25px currentColor',
      opacity: 1,
    },
    med: {
      borderWidth: '1.5px',
      boxShadow: '0 8px 32px -8px currentColor',
      opacity: 0.9,
    },
    low: {
      borderWidth: '1px',
      boxShadow: 'none',
      opacity: 0.7,
    }
  }[priority as 'high' | 'med' | 'low'] || {};

  const customStyles = {
    backgroundColor: data.backgroundColor || undefined,
    borderColor: data.borderColor || undefined,
    color: data.textColor || undefined,
    padding: data.padding ? `${data.padding}px` : undefined,
    borderRadius: data.borderRadius ? `${data.borderRadius}px` : undefined,
  };

  return (
    <div 
      style={{ ...style, ...priorityStyles, ...customStyles }} 
      className={cn(
        "react-flow__node-default transition-all duration-500",
        priority === 'high' && "ring-2 ring-current/20 ring-offset-4 ring-offset-transparent"
      )}
    >
      <Handle type="target" position={Position.Top} style={{ visibility: 'hidden' }} />
      <div className="flex flex-col items-center gap-1.5 py-1">
        <div className="flex items-center gap-2">
          <Icon className={cn(
            "w-4 h-4",
            priority === 'high' ? "opacity-100" : "opacity-70"
          )} />
          <span className={cn(
            "whitespace-nowrap",
            priority === 'high' ? "font-black" : "font-bold"
          )}>{data.label}</span>
        </div>
        {data.role && (
          <div className="px-1.5 py-0.5 rounded bg-current/10 border border-current/20">
            <span className="text-[7px] font-black uppercase tracking-widest opacity-80 whitespace-nowrap">
              {data.role}
            </span>
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} style={{ visibility: 'hidden' }} />
    </div>
  );
};

const nodeTypes = {
  custom: CustomNode,
};

interface FlowGraphProps {
  nodes: Node[];
  edges: Edge[];
  theme?: 'dark' | 'light' | 'high-contrast';
  onDropComponent?: (comp: any, position: { x: number, y: number }) => void;
  onNodeClick?: (event: React.MouseEvent, node: Node) => void;
  onConnect?: (params: { source: string, target: string }) => void;
  onRefactor?: (nodeId: string, label: string) => void;
  onGenerateCode?: (nodeId: string, label: string) => void;
  onEditNode?: (nodeId: string, label: string) => void;
  onDeleteNode?: (nodeId: string, label: string) => void;
  onUpdateNodeStyle?: (nodeId: string, style: any) => void;
  isAnalyzing?: boolean;
}

export default function FlowGraph({ 
  nodes, 
  edges, 
  theme = 'dark', 
  onDropComponent, 
  onNodeClick, 
  onConnect,
  onRefactor,
  onGenerateCode,
  onEditNode,
  onDeleteNode,
  onUpdateNodeStyle,
  isAnalyzing = false
}: FlowGraphProps) {
  const [selectedNode, setSelectedNode] = useState<{ node: Node; position: { x: number, y: number } } | null>(null);

  const isHighContrast = theme === 'high-contrast';
  const colorMode = theme === 'light' ? 'light' : 'dark';

  const isSelectedAnalyzing = useMemo(() => {
    return isAnalyzing && selectedNode?.node.data?.label;
  }, [isAnalyzing, selectedNode]);

  const themedNodes = useMemo(() => {
    return nodes.map(node => {
      const roleLower = (node.data?.role as string || '').toLowerCase();
      const isDatabase = roleLower.includes('db') || roleLower.includes('database');
      const isBackend = roleLower.includes('server') || roleLower.includes('backend') || roleLower.includes('api');
      const isFrontend = roleLower.includes('ui') || roleLower.includes('frontend') || roleLower.includes('view') || roleLower.includes('page') || roleLower.includes('client');

      const baseStyle = { 
        ...node.style,
        padding: '16px 24px',
        fontSize: '12px',
        fontWeight: '700',
        textAlign: 'center' as const,
        display: 'flex',
        flexDirection: 'column' as const,
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: '160px',
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        letterSpacing: '0.025em',
        textTransform: 'uppercase' as const,
      };
      
      if (isHighContrast) {
        let borderColor = '#0f0';
        let shadowColor = '#0f0';
        
        if (isDatabase) {
          borderColor = '#fbbf24'; 
          shadowColor = '#fbbf24';
        } else if (isBackend) {
          borderColor = '#22d3ee'; 
          shadowColor = '#22d3ee';
        } else if (isFrontend) {
          borderColor = '#f472b6'; 
          shadowColor = '#f472b6';
        }

        return {
          ...node,
          style: {
            ...baseStyle,
            backgroundColor: '#000',
            borderColor,
            color: borderColor,
            boxShadow: `0 0 20px ${shadowColor}44`,
            borderWidth: '2px',
            borderRadius: isDatabase ? '0px' : isBackend ? '8px' : '999px',
          }
        };
      }

      let roleStyles = {};
      
      if (theme === 'dark') {
        if (isDatabase) {
          roleStyles = {
            backgroundColor: 'rgba(251, 191, 36, 0.05)',
            borderColor: 'rgba(251, 191, 36, 0.3)',
            color: '#fbbf24',
            boxShadow: '0 8px 32px -8px rgba(251, 191, 36, 0.2)',
          };
        } else if (isBackend) {
          roleStyles = {
            backgroundColor: 'rgba(34, 211, 238, 0.05)',
            borderColor: 'rgba(34, 211, 238, 0.3)',
            color: '#22d3ee',
            boxShadow: '0 8px 32px -8px rgba(34, 211, 238, 0.2)',
          };
        } else if (isFrontend) {
          roleStyles = {
            backgroundColor: 'rgba(244, 114, 182, 0.05)',
            borderColor: 'rgba(244, 114, 182, 0.3)',
            color: '#f472b6',
            boxShadow: '0 8px 32px -8px rgba(244, 114, 182, 0.2)',
          };
        } else {
          roleStyles = {
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            borderColor: 'rgba(255, 255, 255, 0.1)',
            color: 'rgba(255, 255, 255, 0.7)',
          };
        }
      } else if (theme === 'light') {
        if (isDatabase) {
          roleStyles = {
            backgroundColor: '#fffbeb',
            borderColor: '#fcd34d',
            color: '#92400e',
            boxShadow: '0 4px 12px rgba(245, 158, 11, 0.1)',
          };
        } else if (isBackend) {
          roleStyles = {
            backgroundColor: '#ecfeff',
            borderColor: '#67e8f9',
            color: '#155e75',
            boxShadow: '0 4px 12px rgba(6, 182, 212, 0.1)',
          };
        } else if (isFrontend) {
          roleStyles = {
            backgroundColor: '#fdf2f8',
            borderColor: '#f9a8d4',
            color: '#9d174d',
            boxShadow: '0 4px 12px rgba(236, 72, 153, 0.1)',
          };
        } else {
          roleStyles = {
            backgroundColor: '#f8fafc',
            borderColor: '#e2e8f0',
            color: '#475569',
          };
        }
      }

      return {
        ...node,
        type: 'custom',
        data: {
          ...node.data,
          role: node.data?.role || (isDatabase ? 'Database' : isBackend ? 'API' : isFrontend ? 'UI' : 'Component'),
          priority: node.data?.priority || 'med'
        },
        style: {
          ...baseStyle,
          borderRadius: isDatabase ? '4px' : isBackend ? '14px' : '40px',
          borderWidth: '1.5px',
          opacity: 1,
          ...roleStyles
        }
      };
    });
  }, [nodes, isHighContrast, theme]);

  const themedEdges = useMemo(() => {
    return edges.map(edge => {
      const baseStyle = { ...edge.style };
      
      if (isHighContrast) {
        return {
          ...edge,
          style: {
            stroke: '#0f0',
            strokeWidth: 2,
            ...baseStyle,
          },
          animated: edge.animated !== undefined ? edge.animated : true,
        };
      }
      
      const defaultStroke = theme === 'light' ? '#6366f1' : '#94a3b8';
      const defaultWidth = 1.5;

      return {
        ...edge,
        style: {
          stroke: defaultStroke,
          strokeWidth: defaultWidth,
          ...baseStyle,
        }
      };
    });
  }, [edges, theme, isHighContrast]);

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();

      const data = event.dataTransfer.getData('application/reactflow');

      // check if the dropped element is valid
      if (!data) return;

      const comp = JSON.parse(data);

      // get drop position
      const target = event.target as HTMLElement;
      const reactFlowBounds = target.closest('.react-flow')?.getBoundingClientRect();
      
      if (!reactFlowBounds) return;

      const position = {
        x: event.clientX - reactFlowBounds.left,
        y: event.clientY - reactFlowBounds.top,
      };

      onDropComponent?.(comp, position);
    },
    [onDropComponent]
  );

  const handleNodeClick = useCallback((event: React.MouseEvent, node: Node) => {
    // Get container bounds
    const target = event.currentTarget as HTMLElement;
    const bounds = target.getBoundingClientRect();
    
    // Position tooltip relative to container
    setSelectedNode({ 
      node, 
      position: { 
        x: event.clientX - bounds.left, 
        y: event.clientY - bounds.top 
      } 
    });

    onNodeClick?.(event, node);
  }, [onNodeClick]);

  const dependencies = useMemo(() => {
    if (!selectedNode) return { upstream: [], downstream: [] };

    const nodeId = selectedNode.node.id;
    
    const upstream = Array.from(new Set(edges
      .filter(e => e.target === nodeId)
      .map(e => e.source)))
      .map(sourceId => {
        const sourceNode = nodes.find(n => n.id === sourceId);
        return {
          id: sourceId,
          label: sourceNode?.data?.label as string || 'Unknown',
          isGenerated: !!sourceNode?.data?.isGenerated,
          isMissing: !sourceNode
        };
      });

    const downstream = Array.from(new Set(edges
      .filter(e => e.source === nodeId)
      .map(e => e.target)))
      .map(targetId => {
        const targetNode = nodes.find(n => n.id === targetId);
        return {
          id: targetId,
          label: targetNode?.data?.label as string || 'Unknown',
          isGenerated: !!targetNode?.data?.isGenerated,
          isMissing: !targetNode
        };
      });

    return { upstream, downstream };
  }, [selectedNode, edges, nodes]);

  return (
    <div className={cn(
      "h-[500px] w-full border rounded-xl overflow-hidden transition-all relative",
      theme === 'dark' ? "bg-gray-900/50 border-white/10" :
      theme === 'light' ? "bg-gray-50 border-gray-200" :
      "bg-black border-[#0f0]/30"
    )}>
      <ReactFlow
        nodes={themedNodes}
        edges={themedEdges}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onNodeClick={handleNodeClick}
        onPaneClick={() => setSelectedNode(null)}
        onConnect={(params) => onConnect?.({ source: params.source, target: params.target })}
        nodeTypes={nodeTypes}
        fitView
        colorMode={colorMode}
        proOptions={{ hideAttribution: true }}
      >
        <Background 
          color={theme === 'light' ? "#ccc" : isHighContrast ? "#0f0" : "#333"} 
          gap={20} 
        />
        <Controls />
        <MiniMap
          style={{
            backgroundColor: theme === 'light' ? '#fff' : '#111',
          }}
          nodeStrokeColor={(n) => {
            if (n.type === 'input') return '#0041d0';
            if (n.type === 'output') return '#ff0072';
            return theme === 'light' ? '#ccc' : '#eee';
          }}
          nodeColor={(n) => {
            if (n.type === 'input') return '#0041d0';
            return theme === 'light' ? '#fff' : '#222';
          }}
          nodeBorderRadius={2}
        />

        <AnimatePresence>
          {selectedNode && (
            <Panel position="top-right">
              <motion.div
                initial={{ opacity: 0, x: 20, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 20, scale: 0.95 }}
                className={cn(
                  "w-64 p-4 rounded-xl border shadow-2xl backdrop-blur-md",
                  theme === 'dark' ? "bg-gray-900/90 border-white/10 text-white" :
                  theme === 'light' ? "bg-white/90 border-gray-200 text-gray-900" :
                  "bg-black/90 border-[#0f0]/50 text-[#0f0]"
                )}
              >
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/10">
                  <div className="flex flex-col">
                    <span className="text-[10px] font-bold uppercase tracking-widest opacity-50">Component</span>
                    <h3 className="font-bold text-sm truncate max-w-[150px]">{selectedNode.node.data?.label as string}</h3>
                  </div>
                  <button 
                    onClick={() => setSelectedNode(null)}
                    className="p-1.5 hover:bg-white/10 rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-4">
                  {/* Upstream */}
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <ArrowUpRight className="w-3.5 h-3.5 text-blue-400" />
                      <span className="text-[10px] font-bold uppercase tracking-tight opacity-70">Upstream (Providers)</span>
                    </div>
                    <div className="space-y-1.5">
                      {dependencies.upstream.length > 0 ? (
                        dependencies.upstream.map(dep => (
                          <div key={dep.id} className="flex items-center justify-between p-2 rounded-lg bg-white/5 border border-white/5">
                            <span className="text-xs font-medium truncate max-w-[120px]">{dep.label}</span>
                            <div className="flex items-center gap-1.5">
                              {dep.isMissing ? (
                                <div title="Missing"><AlertTriangle className="w-3.5 h-3.5 text-red-500" /></div>
                              ) : dep.isGenerated ? (
                                <div title="Generated"><CheckCircle2 className="w-3.5 h-3.5 text-green-500" /></div>
                              ) : (
                                <div title="Pending generation"><Clock className="w-3.5 h-3.5 text-amber-500" /></div>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-[10px] opacity-40 italic py-1">No upstream dependencies</p>
                      )}
                    </div>
                  </div>

                  {/* Downstream */}
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <ArrowDownRight className="w-3.5 h-3.5 text-pink-400" />
                      <span className="text-[10px] font-bold uppercase tracking-tight opacity-70">Downstream (Consumers)</span>
                    </div>
                    <div className="space-y-1.5">
                      {dependencies.downstream.length > 0 ? (
                        dependencies.downstream.map(dep => (
                          <div key={dep.id} className="flex items-center justify-between p-2 rounded-lg bg-white/5 border border-white/5">
                            <span className="text-xs font-medium truncate max-w-[120px]">{dep.label}</span>
                            <div className="flex items-center gap-1.5">
                              {dep.isMissing ? (
                                <div title="Missing"><AlertTriangle className="w-3.5 h-3.5 text-red-500" /></div>
                              ) : dep.isGenerated ? (
                                <div title="Generated"><CheckCircle2 className="w-3.5 h-3.5 text-green-500" /></div>
                              ) : (
                                <div title="Pending generation"><Clock className="w-3.5 h-3.5 text-amber-500" /></div>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                         <p className="text-[10px] opacity-40 italic py-1">No downstream dependencies</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between">
                   <div className="flex items-center gap-2">
                      <div className={cn(
                        "w-2 h-2 rounded-full",
                        selectedNode.node.data?.isGenerated ? "bg-green-500 shadow-[0_0_8px_#22c55e]" : "bg-amber-500 shadow-[0_0_8px_#f59e0b]"
                      )} />
                      <span className="text-[10px] font-bold opacity-70">
                        {selectedNode.node.data?.isGenerated ? "Code Ready" : "Generation Pending"}
                      </span>
                   </div>

                   {selectedNode.node.data?.isGenerated ? (
                      <button 
                        onClick={() => onRefactor?.(selectedNode.node.id, selectedNode.node.data.label as string)}
                        disabled={isAnalyzing}
                        className="flex items-center gap-1.5 px-2 py-1 rounded bg-purple-500/10 text-purple-400 text-[10px] font-bold uppercase tracking-wider hover:bg-purple-500/20 transition-all border border-purple-500/20 disabled:opacity-50"
                      >
                        {isAnalyzing ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        Refactor
                      </button>
                    ) : (
                      <button 
                        onClick={() => onGenerateCode?.(selectedNode.node.id, selectedNode.node.data.label as string)}
                        disabled={isAnalyzing}
                        className="flex items-center gap-1.5 px-2 py-1 rounded bg-indigo-500/10 text-indigo-400 text-[10px] font-bold uppercase tracking-wider hover:bg-indigo-500/20 transition-all border border-indigo-500/20 disabled:opacity-50"
                      >
                        {isAnalyzing ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Code className="w-3 h-3" />
                        )}
                        Generate
                      </button>
                    )}
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onEditNode?.(selectedNode.node.id, selectedNode.node.data.label as string)}
                    className={cn(
                      "flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border",
                      theme === 'dark' ? "bg-white/5 border-white/10 hover:bg-white/10 text-white" :
                      theme === 'light' ? "bg-gray-50 border-gray-200 hover:bg-gray-100 text-gray-700" :
                      "bg-black border-[#0f0]/30 hover:border-[#0f0] text-[#0f0]"
                    )}
                  >
                    <Pencil className="w-3 h-3" />
                    Edit
                  </button>
                  <button
                    onClick={() => {
                      if (selectedNode.node.data?.label && window.confirm(`Are you sure you want to delete ${selectedNode.node.data.label}?`)) {
                        onDeleteNode?.(selectedNode.node.id, selectedNode.node.data.label as string);
                        setSelectedNode(null);
                      }
                    }}
                    className={cn(
                      "flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border",
                      "bg-red-500/10 border-red-500/20 hover:bg-red-500/20 text-red-500"
                    )}
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                </div>

                {/* Style Customization Section */}
                <div className="mt-4 pt-4 border-t border-white/5 space-y-4">
                  <div className="flex items-center gap-2">
                    <Paintbrush className="w-3.5 h-3.5 text-indigo-400" />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Node Style</span>
                  </div>

                  <div className="space-y-3">
                    {/* Colors */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <label className="text-[8px] font-bold uppercase tracking-tighter text-gray-500">Background</label>
                        <input 
                          type="color" 
                          value={(selectedNode.node.data as any)?.backgroundColor || '#1e1b4b'}
                          onChange={(e) => onUpdateNodeStyle?.(selectedNode.node.id, { backgroundColor: e.target.value })}
                          className="w-full h-6 rounded bg-transparent border-none cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] font-bold uppercase tracking-tighter text-gray-500">Border</label>
                        <input 
                          type="color" 
                          value={(selectedNode.node.data as any)?.borderColor || '#4f46e5'}
                          onChange={(e) => onUpdateNodeStyle?.(selectedNode.node.id, { borderColor: e.target.value })}
                          className="w-full h-6 rounded bg-transparent border-none cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] font-bold uppercase tracking-tighter text-gray-500">Text</label>
                        <input 
                          type="color" 
                          value={(selectedNode.node.data as any)?.textColor || '#ffffff'}
                          onChange={(e) => onUpdateNodeStyle?.(selectedNode.node.id, { textColor: e.target.value })}
                          className="w-full h-6 rounded bg-transparent border-none cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Dimensions */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div className="flex justify-between items-center">
                          <label className="text-[8px] font-bold uppercase tracking-tighter text-gray-500">Padding</label>
                          <span className="text-[8px] text-gray-400">{(selectedNode.node.data as any)?.padding || 16}px</span>
                        </div>
                        <input 
                          type="range" 
                          min="4" 
                          max="48" 
                          value={(selectedNode.node.data as any)?.padding || 16}
                          onChange={(e) => onUpdateNodeStyle?.(selectedNode.node.id, { padding: parseInt(e.target.value) })}
                          className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between items-center">
                          <label className="text-[8px] font-bold uppercase tracking-tighter text-gray-500">Radius</label>
                          <span className="text-[8px] text-gray-400">{(selectedNode.node.data as any)?.borderRadius || 8}px</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="32" 
                          value={(selectedNode.node.data as any)?.borderRadius || 8}
                          onChange={(e) => onUpdateNodeStyle?.(selectedNode.node.id, { borderRadius: parseInt(e.target.value) })}
                          className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                        />
                      </div>
                    </div>
                  </div>
                </div>

              </motion.div>
            </Panel>
          )}
        </AnimatePresence>
      </ReactFlow>
    </div>
  );
}
