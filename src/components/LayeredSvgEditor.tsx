import React, { useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Layers,
  Sparkles,
  Type as TypeIcon,
} from 'lucide-react';
import { DEFAULT_EDITABLE_SVG } from '../data/studioLibrary';

interface LayerMeta {
  index: number;
  id: string;
  label: string;
  visible: boolean;
  fill: string;
}

interface TextMeta {
  index: number;
  text: string;
}

function sanitizeSvg(raw: string): string {
  return DOMPurify.sanitize(raw, { USE_PROFILES: { svg: true } });
}

export const LayeredSvgEditor: React.FC = () => {
  const [prompt, setPrompt] = useState(
    'Layered Roblox 3D animation storyboard card showing a dramatic golden-to-storm lighting shift, expressive Roblox character face decal, ember sparks, and editable shot title banner'
  );
  const [mode, setMode] = useState<'svg_layering' | 'transparent_cutout'>('svg_layering');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '1:1' | '4:3' | '9:16'>('16:9');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [svgSource, setSvgSource] = useState<string>(() => sanitizeSvg(DEFAULT_EDITABLE_SVG));
  const [cutoutPreview, setCutoutPreview] = useState<string | null>(null);
  const [layers, setLayers] = useState<LayerMeta[]>([]);
  const [textNodes, setTextNodes] = useState<TextMeta[]>([]);

  const svgMountRef = useRef<HTMLDivElement | null>(null);

  // Mount sanitized SVG and inspect its <g> layers and <text> elements
  useEffect(() => {
    const host = svgMountRef.current;
    if (!host) return;
    const clean = sanitizeSvg(svgSource);
    host.innerHTML = clean;
    const svgEl = host.querySelector('svg');
    if (svgEl) {
      svgEl.style.width = '100%';
      svgEl.style.height = 'auto';
      svgEl.style.maxHeight = '360px';
      svgEl.style.display = 'block';
    }

    const gNodes = Array.from(host.querySelectorAll('svg > g'));
    const nextLayers: LayerMeta[] = gNodes.map((g, idx) => {
      const firstShape = g.querySelector('[fill]:not([fill="none"])');
      const fillVal = firstShape?.getAttribute('fill') || '#f59e0b';
      const safeHex = /^#[0-9a-fA-F]{6}$/.test(fillVal) ? fillVal : '#f59e0b';
      return {
        index: idx,
        id: g.getAttribute('id') || `layer-${idx + 1}`,
        label: g.getAttribute('data-name') || g.getAttribute('id') || `Layer ${idx + 1}`,
        visible: g.getAttribute('display') !== 'none',
        fill: safeHex,
      };
    });
    setLayers(nextLayers);

    const tNodes = Array.from(host.querySelectorAll('svg text'));
    setTextNodes(tNodes.map((t, idx) => ({ index: idx, text: t.textContent ?? '' })));
  }, [svgSource]);

  const serializeDomSvg = () => {
    const svgEl = svgMountRef.current?.querySelector('svg');
    if (!svgEl) return;
    const serialized = new XMLSerializer().serializeToString(svgEl);
    setSvgSource(sanitizeSvg(serialized));
  };

  const handleToggleLayer = (layerIdx: number) => {
    const gNodes = svgMountRef.current?.querySelectorAll('svg > g');
    const target = gNodes?.[layerIdx];
    if (!target) return;
    const hidden = target.getAttribute('display') === 'none';
    if (hidden) target.removeAttribute('display');
    else target.setAttribute('display', 'none');
    serializeDomSvg();
  };

  const handleReorderLayer = (layerIdx: number, direction: -1 | 1) => {
    const svgEl = svgMountRef.current?.querySelector('svg');
    if (!svgEl) return;
    const gNodes = Array.from(svgEl.querySelectorAll(':scope > g'));
    const swapIdx = layerIdx + direction;
    if (swapIdx < 0 || swapIdx >= gNodes.length) return;
    const current = gNodes[layerIdx];
    const sibling = gNodes[swapIdx];
    if (direction === -1) {
      svgEl.insertBefore(current, sibling);
    } else {
      svgEl.insertBefore(sibling, current);
    }
    serializeDomSvg();
  };

  const handleRecolorLayer = (layerIdx: number, colorHex: string) => {
    const gNodes = svgMountRef.current?.querySelectorAll('svg > g');
    const target = gNodes?.[layerIdx];
    if (!target) return;
    const shapes = target.querySelectorAll('path, rect, circle, ellipse, polygon');
    shapes.forEach((sh) => {
      const f = sh.getAttribute('fill');
      if (f && f !== 'none' && !f.startsWith('url(')) {
        sh.setAttribute('fill', colorHex);
      }
    });
    serializeDomSvg();
  };

  const handleEditText = (textIdx: number, nextValue: string) => {
    const tNodes = svgMountRef.current?.querySelectorAll('svg text');
    const target = tNodes?.[textIdx];
    if (!target) return;
    target.textContent = nextValue;
    setTextNodes((prev) =>
      prev.map((item) => (item.index === textIdx ? { ...item, text: nextValue } : item))
    );
  };

  const handleExportSvg = () => {
    const svgEl = svgMountRef.current?.querySelector('svg');
    const content = svgEl ? new XMLSerializer().serializeToString(svgEl) : svgSource;
    const blob = new Blob([content], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bloxforge-editable-layers.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/layered-svg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), mode, aspectRatio }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (mode === 'transparent_cutout' && data.previewDataUrl) {
        setCutoutPreview(data.previewDataUrl);
      } else if (data.svgMarkup) {
        setCutoutPreview(null);
        setSvgSource(sanitizeSvg(data.svgMarkup));
      } else if (data.previewDataUrl) {
        setCutoutPreview(data.previewDataUrl);
      } else {
        throw new Error('Model returned no SVG or image payload.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nano Banana 3 generation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleGenerate} className="p-4 rounded-lg bg-[#13161D] border border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Nano Banana 3 Editable Layers & Roblox Decal Studio
            </h3>
            <p className="text-xs text-slate-400">
              Generate layered SVGs (toggle/reorder groups, edit text live, recolor) or transparent PNG cutouts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Generation mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as 'svg_layering' | 'transparent_cutout')}
              className="px-2.5 py-1.5 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-200"
            >
              <option value="svg_layering">Layered SVG (Editable)</option>
              <option value="transparent_cutout">Transparent PNG Cutout</option>
            </select>
            <select
              aria-label="Aspect ratio"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as '16:9' | '1:1' | '4:3' | '9:16')}
              className="px-2.5 py-1.5 rounded bg-[#0B0D11] border border-slate-700 text-xs font-mono text-slate-200"
            >
              <option value="16:9">16:9</option>
              <option value="1:1">1:1</option>
              <option value="4:3">4:3</option>
              <option value="9:16">9:16</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            aria-label="Layered graphic prompt"
            placeholder="Describe Roblox face decals, HUD cards, or storyboard layers..."
            className="flex-1 px-3.5 py-2.5 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loading ? 'Generating...' : 'Generate with Nano Banana 3'}
          </button>
        </div>
        {error && (
          <div className="p-3 rounded bg-rose-950/50 border border-rose-800 text-xs text-rose-200">
            {error}
          </div>
        )}
      </form>

      {/* Interactive SVG Canvas + Layer Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 p-4 rounded-lg bg-[#0F1218] border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              {cutoutPreview ? 'Transparent PNG Cutout Preview' : 'Live Sanitized SVG Canvas'}
            </span>
            <div className="flex items-center gap-2">
              {cutoutPreview ? (
                <a
                  href={cutoutPreview}
                  download="bloxforge-cutout.png"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export PNG
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleExportSvg}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .SVG
                </button>
              )}
            </div>
          </div>

          {cutoutPreview ? (
            <div
              className="rounded-lg p-6 flex items-center justify-center border border-slate-800"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #161b26 25%, transparent 25%), linear-gradient(-45deg, #161b26 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #161b26 75%), linear-gradient(-45deg, transparent 75%, #161b26 75%)',
                backgroundSize: '20px 20px',
                backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
              }}
            >
              <img
                src={cutoutPreview}
                alt="Generated transparent Roblox graphic cutout"
                referrerPolicy="no-referrer"
                className="max-h-[340px] object-contain"
              />
            </div>
          ) : (
            <div
              ref={svgMountRef}
              data-testid="editable-svg-canvas"
              className="rounded-lg overflow-hidden bg-[#090B0F] border border-slate-800/80 p-3"
            />
          )}
        </div>

        {/* Layer Controls & Live Text Copy Editor */}
        <div className="lg:col-span-4 space-y-4">
          <div className="p-4 rounded-lg bg-[#13161D] border border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              SVG Layers ({layers.length})
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {layers.map((layer, idx) => (
                <div
                  key={`${layer.id}-${idx}`}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-[#0B0D11] border border-slate-800 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleToggleLayer(idx)}
                      aria-label={`Toggle layer ${layer.label}`}
                      className="text-slate-300 hover:text-amber-400 cursor-pointer"
                    >
                      {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-600" />}
                    </button>
                    <span className={`truncate ${layer.visible ? 'text-slate-200' : 'text-slate-500 line-through'}`}>
                      {layer.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="color"
                      aria-label={`Color for ${layer.label}`}
                      value={layer.fill}
                      onChange={(e) => handleRecolorLayer(idx, e.target.value)}
                      className="w-5 h-5 rounded bg-transparent cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => handleReorderLayer(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Move ${layer.label} down`}
                      className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReorderLayer(idx, 1)}
                      disabled={idx === layers.length - 1}
                      aria-label={`Move ${layer.label} up`}
                      className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {textNodes.length > 0 && (
            <div className="p-4 rounded-lg bg-[#13161D] border border-slate-800 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <TypeIcon className="w-3.5 h-3.5 text-sky-400" />
                Edit SVG Copy Live
              </div>
              {textNodes.map((tn) => (
                <input
                  key={tn.index}
                  type="text"
                  aria-label={`SVG text node ${tn.index + 1}`}
                  value={tn.text}
                  onChange={(e) => handleEditText(tn.index, e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
