import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Stage, Layer, Image as KonvaImage, Rect, Text } from 'react-konva';
import useImage from 'use-image';

export const CATEGORY_COLORS = {
  C1: '#E74C3C',
  C2: '#E67E22',
  C3: '#F1C40F',
  C4: '#2ECC71',
  C5: '#3498DB',
  C6: '#9B59B6',
  C7: '#FF69B4',
  C8: '#8B4513',
  C9: '#00CED1',
  C10: '#95A5A6',
};

function hexToRgba(hex, alpha = 0.25) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 8;
const ZOOM_STEP = 1.15;

export default function AnnotationCanvas({
  imageUrl,
  originalWidth,
  originalHeight,
  annotations,
  onAnnotationsChange,
  activeCategory,
  isC8,
  isC10,
  selectedBoxId,
  onSelectBox,
}) {
  const containerRef = useRef(null);
  const stageRef = useRef(null);
  const [stageSize, setStageSize] = useState({ width: 800, height: 600 });
  const [contentScale, setContentScale] = useState(1);

  // Drawing state (in stage content space, already zoom-compensated)
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawStart, setDrawStart] = useState(null);
  const [drawCurrent, setDrawCurrent] = useState(null);

  // Pan state
  const [isPanning, setIsPanning] = useState(false);
  const panAnchorRef = useRef(null);

  const [konvaImage] = useImage(imageUrl, 'Anonymous');

  // Recompute stage size when container or image dimensions change
  const updateStageSize = useCallback(() => {
    if (!containerRef.current || !originalWidth || !originalHeight) return;
    const containerW = containerRef.current.offsetWidth;
    const ratio = containerW / originalWidth;
    setContentScale(ratio);
    setStageSize({ width: containerW, height: originalHeight * ratio });
    // Reset zoom/pan when image changes
    if (stageRef.current) {
      stageRef.current.scale({ x: 1, y: 1 });
      stageRef.current.position({ x: 0, y: 0 });
    }
  }, [originalWidth, originalHeight]);

  useEffect(() => {
    updateStageSize();
    const ro = new ResizeObserver(updateStageSize);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [updateStageSize]);

  // ── Zoom helpers ─────────────────────────────────────────────────────────

  const applyZoom = useCallback((newScale, focalScreenX, focalScreenY) => {
    const stage = stageRef.current;
    if (!stage) return;
    const clamped = Math.min(Math.max(newScale, MIN_ZOOM), MAX_ZOOM);
    const oldScale = stage.scaleX();
    const mousePointTo = {
      x: (focalScreenX - stage.x()) / oldScale,
      y: (focalScreenY - stage.y()) / oldScale,
    };
    stage.scale({ x: clamped, y: clamped });
    stage.position({
      x: focalScreenX - mousePointTo.x * clamped,
      y: focalScreenY - mousePointTo.y * clamped,
    });
    stage.batchDraw();
  }, []);

  const handleWheel = useCallback((e) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const ptr = stage.getPointerPosition();
    const direction = e.evt.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
    applyZoom(stage.scaleX() * direction, ptr.x, ptr.y);
  }, [applyZoom]);

  const handleZoomIn = () => {
    const stage = stageRef.current;
    if (!stage) return;
    const cx = stageSize.width / 2;
    const cy = stageSize.height / 2;
    applyZoom(stage.scaleX() * ZOOM_STEP, cx, cy);
  };

  const handleZoomOut = () => {
    const stage = stageRef.current;
    if (!stage) return;
    const cx = stageSize.width / 2;
    const cy = stageSize.height / 2;
    applyZoom(stage.scaleX() / ZOOM_STEP, cx, cy);
  };

  const handleResetZoom = () => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.scale({ x: 1, y: 1 });
    stage.position({ x: 0, y: 0 });
    stage.batchDraw();
  };

  // ── Drawing & pan logic ───────────────────────────────────────────────────

  const canDraw = !!(activeCategory && !isC8 && !isC10);

  // Pointer position in stage content space (0..stageW × 0..stageH)
  // getRelativePointerPosition accounts for the stage's own zoom+pan transform
  const getContentPos = () => {
    const stage = stageRef.current;
    return stage ? stage.getRelativePointerPosition() : { x: 0, y: 0 };
  };

  const handleMouseDown = (e) => {
    if (e.evt.button !== 0) return;

    const clickedOnRect =
      e.target !== e.target.getStage() && e.target.getClassName() === 'Rect';

    if (clickedOnRect) return; // let the Rect's own onClick handle selection

    if (!canDraw) {
      // Pan mode
      const stage = stageRef.current;
      const ptr = stage.getPointerPosition();
      panAnchorRef.current = {
        screenX: ptr.x,
        screenY: ptr.y,
        stageX: stage.x(),
        stageY: stage.y(),
      };
      setIsPanning(true);
      return;
    }

    onSelectBox(null);
    const pos = getContentPos();
    setIsDrawing(true);
    setDrawStart(pos);
    setDrawCurrent(pos);
  };

  const handleMouseMove = (e) => {
    if (isPanning && panAnchorRef.current) {
      const stage = stageRef.current;
      const ptr = stage.getPointerPosition();
      const anchor = panAnchorRef.current;
      stage.position({
        x: anchor.stageX + (ptr.x - anchor.screenX),
        y: anchor.stageY + (ptr.y - anchor.screenY),
      });
      stage.batchDraw();
      return;
    }
    if (!isDrawing) return;
    setDrawCurrent(getContentPos());
  };

  const handleMouseUp = () => {
    if (isPanning) {
      setIsPanning(false);
      panAnchorRef.current = null;
      return;
    }

    if (!isDrawing || !drawStart || !drawCurrent) {
      setIsDrawing(false);
      return;
    }

    const x = Math.min(drawStart.x, drawCurrent.x);
    const y = Math.min(drawStart.y, drawCurrent.y);
    const w = Math.abs(drawCurrent.x - drawStart.x);
    const h = Math.abs(drawCurrent.y - drawStart.y);

    if (w < 5 || h < 5) {
      setIsDrawing(false);
      setDrawStart(null);
      setDrawCurrent(null);
      return;
    }

    // Convert stage content coords → original image coords
    const newBox = {
      id: `box_${Date.now()}`,
      x: Math.round(x / contentScale),
      y: Math.round(y / contentScale),
      w: Math.round(w / contentScale),
      h: Math.round(h / contentScale),
      category: activeCategory,
    };

    onAnnotationsChange([...annotations, newBox]);
    setIsDrawing(false);
    setDrawStart(null);
    setDrawCurrent(null);
  };

  // ── Preview rect while drawing (stage content coords) ─────────────────────

  const previewRect =
    isDrawing && drawStart && drawCurrent
      ? {
          x: Math.min(drawStart.x, drawCurrent.x),
          y: Math.min(drawStart.y, drawCurrent.y),
          w: Math.abs(drawCurrent.x - drawStart.x),
          h: Math.abs(drawCurrent.y - drawStart.y),
        }
      : null;

  let cursorStyle = 'default';
  if (isPanning) cursorStyle = 'grabbing';
  else if (!canDraw && !isC8 && !isC10) cursorStyle = 'grab';
  else if (canDraw) cursorStyle = 'crosshair';
  else if (isC8 || isC10) cursorStyle = 'not-allowed';

  return (
    <div className="flex flex-col w-full gap-1">
      {/* Zoom toolbar */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <button
          onClick={handleZoomOut}
          className="px-2 py-1 bg-slate-700 hover:bg-slate-600 text-white text-xs rounded"
          title="Zoom out"
        >−</button>
        <button
          onClick={handleZoomIn}
          className="px-2 py-1 bg-slate-700 hover:bg-slate-600 text-white text-xs rounded"
          title="Zoom in"
        >+</button>
        <button
          onClick={handleResetZoom}
          className="px-2 py-1 bg-slate-700 hover:bg-slate-600 text-white text-xs rounded"
          title="Reset zoom"
        >1:1</button>
        <span className="text-xs text-slate-500 ml-1">
          Scroll to zoom · {canDraw ? 'drag to draw' : 'drag to pan'}
        </span>
      </div>

      {/* Canvas */}
      <div
        ref={containerRef}
        className="w-full bg-slate-900 rounded-lg overflow-hidden select-none"
        style={{ touchAction: 'none' }}
      >
        <Stage
          ref={stageRef}
          width={stageSize.width}
          height={stageSize.height}
          style={{ cursor: cursorStyle }}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <Layer>
            {/* Background image — fills stage content space */}
            {konvaImage && (
              <KonvaImage
                image={konvaImage}
                x={0}
                y={0}
                width={stageSize.width}
                height={stageSize.height}
                listening={false}
              />
            )}

            {/* Saved annotation boxes (original coords → stage content coords) */}
            {annotations.map((box) => {
              const color = CATEGORY_COLORS[box.category] || '#ffffff';
              const isSelected = box.id === selectedBoxId;
              const sx = box.x * contentScale;
              const sy = box.y * contentScale;
              const sw = box.w * contentScale;
              const sh = box.h * contentScale;
              return (
                <React.Fragment key={box.id}>
                  <Rect
                    x={sx}
                    y={sy}
                    width={sw}
                    height={sh}
                    stroke={color}
                    strokeWidth={isSelected ? 3 : 2}
                    fill={hexToRgba(color, isSelected ? 0.35 : 0.2)}
                    dash={isSelected ? [8, 4] : undefined}
                    onClick={(e) => {
                      e.cancelBubble = true;
                      onSelectBox(box.id);
                    }}
                  />
                  <Text
                    x={sx + 4}
                    y={sy + 4}
                    text={box.category}
                    fontSize={12}
                    fill={color}
                    fontStyle="bold"
                    listening={false}
                  />
                </React.Fragment>
              );
            })}

            {/* Live preview rect while drawing (stage content coords) */}
            {previewRect && (
              <Rect
                x={previewRect.x}
                y={previewRect.y}
                width={previewRect.w}
                height={previewRect.h}
                stroke={CATEGORY_COLORS[activeCategory] || '#ffffff'}
                strokeWidth={2}
                fill={hexToRgba(CATEGORY_COLORS[activeCategory] || '#ffffff', 0.15)}
                listening={false}
                dash={[6, 3]}
              />
            )}
          </Layer>
        </Stage>
      </div>
    </div>
  );
}
