import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, PointerEvent } from 'react';

import { GeneratorCenterCells } from '@/components/generators/cells/GeneratorCenterCells/GeneratorCenterCells';
import { GeneratorTownshipsCells } from '@/components/generators/cells/GeneratorTownshipsCells/GeneratorTownshipsCells';
import TroopsPanel from '@/components/shared/TroopsPanel/TroopsPanel';
import useSpyViewStore from '@/store/useSpyViewStore';

import styles from './MainScreen.module.sass';

import bgMain_1 from '@/assets/background-main/Terrain-5.png';

const STAGE_WIDTH = 1920;
const STAGE_HEIGHT = 1080;
const PAN_MODE_MAX_WIDTH = 1600;
const PAN_MODE_MAX_HEIGHT = 850;
const PAN_MODE_MAX_DEVICE_PIXEL_RATIO = 1.15;
const PAN_VIEWPORT_WIDTH = 1440;
const PAN_VIEWPORT_HEIGHT = 900;
const PAN_DRAG_THRESHOLD = 10;

type TownshipAnchors = {
  topLeft: { x: number; y: number };
  topRight: { x: number; y: number };
  bottomLeft: { x: number; bottom: number };
  bottomRight: { x: number; bottom: number };
};

type MapPreset = {
  center: { x: number; y: number };
  townships: TownshipAnchors;
  troopsPanel: { x: number; bottom: number };
  contentScale: number;
};

const MAP_PRESET_16_9: MapPreset = {
  center: {
    x: 960,
    y: 450,
  },
  townships: {
    topLeft: { x: 350, y: 140 },
    topRight: { x: 1570, y: 140 },
    bottomLeft: { x: 240, bottom: 130 },
    bottomRight: { x: 1680, bottom: 130 },
  },
  troopsPanel: {
    x: 960,
    bottom: 8,
  },
  contentScale: 1.15,
};

const MAP_PRESET_16_10: MapPreset = {
  center: {
    x: 960,
    y: 480,
  },
  townships: {
    topLeft: { x: 350, y: 140 },
    topRight: { x: 1570, y: 140 },
    bottomLeft: { x: 240, bottom: 130 },
    bottomRight: { x: 1680, bottom: 130 },
  },
  troopsPanel: {
    x: 960,
    bottom: 18,
  },
  contentScale: 1.12,
};

const MAP_PRESET_21_9: MapPreset = {
  center: {
    x: 960,
    y: 585,
  },
  townships: {
    topLeft: { x: 260, y: 200 },
    topRight: { x: 1630, y: 200 },
    bottomLeft: { x: 240, bottom: 210 },
    bottomRight: { x: 1680, bottom: 210 },
  },
  troopsPanel: {
    x: 960,
    bottom: 8,
  },
  contentScale: 1.3,
};

const ASPECT_16_10 = 16 / 10;
const ASPECT_16_9 = 16 / 9;
const ASPECT_21_9 = 21 / 9;

function clamp(value: number, min = 0, max = 1) {
  return Math.min(Math.max(value, min), max);
}

function lerp(from: number, to: number, progress: number) {
  return from + (to - from) * progress;
}

function lerpPoint<T extends Record<string, number>>(
  from: T,
  to: T,
  progress: number,
): T {
  return Object.keys(from).reduce((result, key) => {
    return {
      ...result,
      [key]: lerp(from[key], to[key], progress),
    };
  }, {} as T);
}

function lerpMapPreset(from: MapPreset, to: MapPreset, progress: number): MapPreset {
  return {
    center: lerpPoint(from.center, to.center, progress),
    townships: {
      topLeft: lerpPoint(from.townships.topLeft, to.townships.topLeft, progress),
      topRight: lerpPoint(from.townships.topRight, to.townships.topRight, progress),
      bottomLeft: lerpPoint(from.townships.bottomLeft, to.townships.bottomLeft, progress),
      bottomRight: lerpPoint(
        from.townships.bottomRight,
        to.townships.bottomRight,
        progress,
      ),
    },
    troopsPanel: lerpPoint(from.troopsPanel, to.troopsPanel, progress),
    contentScale: lerp(from.contentScale, to.contentScale, progress),
  };
}

function getMapPresetForViewport(viewport: { width: number; height: number }) {
  const aspect = viewport.width / viewport.height;
  const tallProgress = clamp((ASPECT_16_9 - aspect) / (ASPECT_16_9 - ASPECT_16_10));
  const wideProgress = clamp((aspect - ASPECT_16_9) / (ASPECT_21_9 - ASPECT_16_9));

  if (wideProgress > 0) {
    return lerpMapPreset(MAP_PRESET_16_9, MAP_PRESET_21_9, wideProgress);
  }

  return lerpMapPreset(MAP_PRESET_16_9, MAP_PRESET_16_10, tallProgress);
}

function clampPan(
  pan: { x: number; y: number },
  viewport: { width: number; height: number },
  content: { width: number; height: number; scale: number },
) {
  const maxX = Math.max(0, (content.width * content.scale - viewport.width) / 2);
  const maxY = Math.max(0, (content.height * content.scale - viewport.height) / 2);

  return {
    x: Math.min(Math.max(pan.x, -maxX), maxX),
    y: Math.min(Math.max(pan.y, -maxY), maxY),
  };
}

const MainScreen = () => {
  const { isViewing, snapshot } = useSpyViewStore();
  const screenRef = useRef<HTMLDivElement | null>(null);
  const [stageScale, setStageScale] = useState(1);
  const [stageHeight, setStageHeight] = useState(STAGE_HEIGHT);
  const [mapPreset, setMapPreset] = useState(MAP_PRESET_21_9);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [stageViewport, setStageViewport] = useState({
    width: STAGE_WIDTH,
    height: STAGE_HEIGHT,
  });
  const [isPanMode, setIsPanMode] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef({
    isPointerDown: false,
    isDragging: false,
    pointerId: 0,
    startX: 0,
    startY: 0,
    panX: 0,
    panY: 0,
  });
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const screen = screenRef.current;
    if (!screen) return;

    const updateScale = () => {
      const { width, height } = screen.getBoundingClientRect();
      const availableWidth = Math.min(width, STAGE_WIDTH);
      const shouldUsePanMode =
        width < PAN_MODE_MAX_WIDTH ||
        height < PAN_MODE_MAX_HEIGHT ||
        window.devicePixelRatio > PAN_MODE_MAX_DEVICE_PIXEL_RATIO;
      const nextScale = shouldUsePanMode
        ? 1
        : Math.max(availableWidth / STAGE_WIDTH, 0.1);
      const nextStageHeight = shouldUsePanMode ? STAGE_HEIGHT : height / nextScale;
      const nextStageViewport = shouldUsePanMode
        ? {
            width: Math.min(width, PAN_VIEWPORT_WIDTH),
            height: Math.min(height, PAN_VIEWPORT_HEIGHT),
          }
        : {
            width: availableWidth,
            height,
          };

      setIsPanMode(shouldUsePanMode);
      setStageScale(nextScale);
      setStageHeight(nextStageHeight);
      setStageViewport(nextStageViewport);
      setMapPreset(getMapPresetForViewport({ width, height }));
      setPan((currentPan) =>
        shouldUsePanMode
          ? clampPan(currentPan, nextStageViewport, {
              width: STAGE_WIDTH,
              height: nextStageHeight,
              scale: nextScale,
            })
          : { x: 0, y: 0 },
      );
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    updateScale();

    const resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateScale);
    resizeObserver?.observe(screen);
    window.addEventListener('resize', updateScale);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, []);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!isPanMode || event.button !== 0) return;
    if ((event.target as HTMLElement).closest('button, a, input, textarea, select')) {
      return;
    }

    dragRef.current = {
      isPointerDown: true,
      isDragging: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: pan.x,
      panY: pan.y,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!isPanMode || !drag.isPointerDown || drag.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    const hasPassedThreshold =
      Math.abs(deltaX) >= PAN_DRAG_THRESHOLD || Math.abs(deltaY) >= PAN_DRAG_THRESHOLD;

    if (!drag.isDragging && !hasPassedThreshold) return;

    drag.isDragging = true;
    suppressClickRef.current = true;

    setPan(
      clampPan(
        {
          x: drag.panX + deltaX,
          y: drag.panY + deltaY,
        },
        stageViewport,
        {
          width: STAGE_WIDTH,
          height: stageHeight,
          scale: stageScale,
        },
      ),
    );
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const wasDragging = drag.isDragging;

    if (drag.pointerId === event.pointerId) {
      drag.isPointerDown = false;
      drag.isDragging = false;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (wasDragging) {
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
  };

  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;

    suppressClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div className={styles.mainScreen} ref={screenRef}>
      <img src={bgMain_1} className={styles.screenBg} alt="" />
      {isViewing && (
        <div
          style={{
            position: 'fixed',
            top: 8,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 20,
            padding: '6px 14px',
            color: '#111',
            background: '#f1df91',
            border: '2px solid #7b6b25',
            fontWeight: 700,
          }}
        >
          Просмотр разведанного владения: {snapshot?.possession?.title ?? 'Владение'}
        </div>
      )}
      <div
        className={`${styles.gameStage} ${isPanMode ? styles.gameStagePan : ''}`}
        style={{
          width: `${stageViewport.width}px`,
          height: `${stageViewport.height}px`,
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClickCapture={handleClickCapture}
      >
        <div
          className={styles.stageContent}
          style={
            {
              '--center-x': `${mapPreset.center.x}px`,
              '--center-y': `${mapPreset.center.y}px`,
              '--township-top-left-x': `${mapPreset.townships.topLeft.x}px`,
              '--township-top-left-y': `${mapPreset.townships.topLeft.y}px`,
              '--township-top-right-x': `${mapPreset.townships.topRight.x}px`,
              '--township-top-right-y': `${mapPreset.townships.topRight.y}px`,
              '--township-bottom-left-x': `${mapPreset.townships.bottomLeft.x}px`,
              '--township-bottom-left-bottom': `${mapPreset.townships.bottomLeft.bottom}px`,
              '--township-bottom-right-x': `${mapPreset.townships.bottomRight.x}px`,
              '--township-bottom-right-bottom': `${mapPreset.townships.bottomRight.bottom}px`,
              '--troops-x': `${mapPreset.troopsPanel.x}px`,
              '--troops-bottom': `${mapPreset.troopsPanel.bottom}px`,
              '--content-scale': mapPreset.contentScale,
              height: `${stageHeight}px`,
              transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${stageScale})`,
            } as CSSProperties
          }
        >
          <img src={bgMain_1} className={styles.bg} alt="" />
          <div className={styles.mapTone} />
          <div className={styles.playfield}>
            <div className={styles.cityGround} />
            {GeneratorTownshipsCells()}
            <div className={styles.centerAnchor}>{GeneratorCenterCells()}</div>
          </div>
          <TroopsPanel />
        </div>
        <div className={styles.viewportSize}>
          Окно: {viewportSize.width} x {viewportSize.height}
        </div>
      </div>
    </div>
  );
};

export default MainScreen;
