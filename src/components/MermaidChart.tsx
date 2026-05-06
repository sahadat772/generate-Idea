import React, { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { cn } from '../lib/utils';

export default function MermaidChart({ 
  chart, 
  theme = 'dark' 
}: { 
  chart: string; 
  theme?: 'dark' | 'light' | 'high-contrast' 
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    mermaid.initialize({
      startOnLoad: false,
      theme: theme === 'light' ? 'default' : theme === 'high-contrast' ? 'base' : 'dark',
      themeVariables: theme === 'high-contrast' ? {
        primaryColor: '#0f0',
        primaryTextColor: '#fff',
        primaryBorderColor: '#0f0',
        lineColor: '#0f0',
        secondaryColor: '#000',
        tertiaryColor: '#000',
      } : {},
      securityLevel: 'loose',
      fontFamily: theme === 'high-contrast' ? 'JetBrains Mono, monospace' : 'Inter, system-ui, sans-serif',
    });
  }, [theme]);

  useEffect(() => {
    let isMounted = true;
    const render = async () => {
      if (!chart) return;
      try {
        setError(false);
        const id = `mermaid-svg-${Math.random().toString(36).substring(2, 9)}`;
        const { svg: renderedSvg } = await mermaid.render(id, chart);
        if (isMounted) {
          setSvg(renderedSvg);
        }
      } catch (err) {
        console.error("Mermaid error:", err);
        if (isMounted) {
          setError(true);
        }
      }
    };
    render();
    return () => { isMounted = false; };
  }, [chart]);

  if (error) {
    return (
      <div className="w-full text-red-400 p-4 border border-red-900/50 bg-red-900/10 rounded">
        Invalid Mermaid Syntax or Rendering Error
      </div>
    );
  }

  return (
    <div 
      ref={ref} 
      className={cn(
        "w-full flex justify-center p-6 rounded-xl border overflow-hidden transition-all",
        theme === 'dark' ? "bg-gray-900/50 border-white/10" :
        theme === 'light' ? "bg-gray-50 border-gray-200" :
        "bg-black border-[#0f0]/30"
      )}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
