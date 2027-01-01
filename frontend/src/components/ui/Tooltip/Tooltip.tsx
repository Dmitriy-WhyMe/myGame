import {
  CSSProperties,
  HTMLAttributes,
  ReactNode,
  RefCallback,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import ReactDOM from 'react-dom';
import clsx from 'clsx';

import styles from './Tooltip.module.sass';

type TooltipPlacement = 'top' | 'right' | 'bottom' | 'left';

interface TooltipPosition {
  top: number;
  left: number;
  placement: TooltipPlacement;
  arrowLeft?: number;
  arrowTop?: number;
  cursorArrowSide?: TooltipPlacement;
  cursorArrowOffset?: number;
}

interface TooltipProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'content'> {
  children: ReactNode;
  content: ReactNode;
  closeDelay?: number;
  disabled?: boolean;
  maxWidth?: number;
  offset?: number;
  preferredPlacement?: TooltipPlacement;
  anchor?: 'trigger' | 'cursor';
  sideOffset?: number;
  tooltipClassName?: string;
  renderTrigger?: (props: HTMLAttributes<HTMLElement> & {ref: RefCallback<HTMLElement>}) => ReactNode;
}

const VIEWPORT_MARGIN = 8;
const ARROW_MARGIN = 12;

function clamp(value: number, min: number, max: number) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

export function Tooltip({
  children,
  content,
  closeDelay = 0,
  disabled = false,
  maxWidth = 320,
  offset = 10,
  preferredPlacement = 'right',
  anchor = 'trigger',
  sideOffset = 40,
  tooltipClassName,
  renderTrigger,
  className,
  onMouseEnter,
  onMouseLeave,
  onMouseMove,
  onFocus,
  onBlur,
  ...rest
}: TooltipProps) {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<{ x: number; y: number } | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const isVisible = isOpen && !disabled && content != null;
  const [position, setPosition] = useState<TooltipPosition>({
    top: 0,
    left: 0,
    placement: preferredPlacement,
  });

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openTooltip = useCallback(() => {
    if (disabled) return;
    clearCloseTimer();
    setIsOpen(true);
  }, [clearCloseTimer, disabled]);

  const closeTooltip = useCallback(() => {
    clearCloseTimer();

    if (closeDelay <= 0) {
      setIsOpen(false);
      return;
    }

    closeTimerRef.current = window.setTimeout(() => {
      setIsOpen(false);
    }, closeDelay);
  }, [clearCloseTimer, closeDelay]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const tooltip = tooltipRef.current;

    if (!trigger || !tooltip) return;

    const triggerRect = trigger.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const cursor = anchor === 'cursor' ? cursorRef.current : null;
    if (cursor) {
      const x = cursor.x;
      const y = cursor.y;
      const left = x + offset + tooltipRect.width <= viewportWidth - VIEWPORT_MARGIN
        ? x + offset
        : x - offset - tooltipRect.width;
      const top = y + offset + tooltipRect.height <= viewportHeight - VIEWPORT_MARGIN
        ? y + offset
        : y - offset - tooltipRect.height;

      const clampedLeft = clamp(left, VIEWPORT_MARGIN, viewportWidth - tooltipRect.width - VIEWPORT_MARGIN);
      const clampedTop = clamp(top, VIEWPORT_MARGIN, viewportHeight - tooltipRect.height - VIEWPORT_MARGIN);
      // Point the tip towards the actual hover coordinate, even after viewport clamping.
      const cursorArrowSide = y <= clampedTop ? 'top'
        : y >= clampedTop + tooltipRect.height ? 'bottom'
        : x <= clampedLeft ? 'left'
        : x >= clampedLeft + tooltipRect.width ? 'right'
        : undefined;
      const cursorArrowOffset = cursorArrowSide === 'top' || cursorArrowSide === 'bottom'
        ? clamp(x - clampedLeft, ARROW_MARGIN, tooltipRect.width - ARROW_MARGIN)
        : cursorArrowSide
          ? clamp(y - clampedTop, ARROW_MARGIN, tooltipRect.height - ARROW_MARGIN)
          : undefined;

      setPosition({
        left: clampedLeft,
        top: clampedTop,
        placement: 'bottom',
        cursorArrowSide,
        cursorArrowOffset,
      });
      return;
    }

    const spaces: Record<TooltipPlacement, number> = {
      top: triggerRect.top - VIEWPORT_MARGIN,
      right: viewportWidth - triggerRect.right - VIEWPORT_MARGIN,
      bottom: viewportHeight - triggerRect.bottom - VIEWPORT_MARGIN,
      left: triggerRect.left - VIEWPORT_MARGIN,
    };
    const requiredSpace: Record<TooltipPlacement, number> = {
      top: tooltipRect.height + offset,
      right: tooltipRect.width + offset,
      bottom: tooltipRect.height + offset,
      left: tooltipRect.width + offset,
    };
    const placements: TooltipPlacement[] = ['top', 'bottom', 'right', 'left'];
    const placement =
      spaces[preferredPlacement] >= requiredSpace[preferredPlacement]
        ? preferredPlacement
        : (placements
            .filter((item) => spaces[item] >= requiredSpace[item])
            .sort((a, b) => spaces[b] - spaces[a])[0] ??
          placements.sort((a, b) => spaces[b] - spaces[a])[0]);

    const centeredLeft = triggerRect.left + triggerRect.width / 2 - tooltipRect.width / 2;
    const centeredTop = triggerRect.top + triggerRect.height / 2 - tooltipRect.height / 2;

    let top =
      placement === 'right' || placement === 'left'
        ? triggerRect.top + sideOffset
        : centeredTop;
    let left =
      placement === 'top' || placement === 'bottom'
        ? triggerRect.left + sideOffset
        : centeredLeft;

    if (placement === 'top') {
      top = triggerRect.top - tooltipRect.height - offset;
    }

    if (placement === 'right') {
      left = triggerRect.right + offset;
    }

    if (placement === 'bottom') {
      top = triggerRect.bottom + offset;
    }

    if (placement === 'left') {
      left = triggerRect.left - tooltipRect.width - offset;
    }

    const clampedTop = clamp(
      top,
      VIEWPORT_MARGIN,
      viewportHeight - tooltipRect.height - VIEWPORT_MARGIN,
    );
    const clampedLeft = clamp(
      left,
      VIEWPORT_MARGIN,
      viewportWidth - tooltipRect.width - VIEWPORT_MARGIN,
    );
    const arrowLeft =
      placement === 'top' || placement === 'bottom'
        ? clamp(
            triggerRect.left + triggerRect.width / 2 - clampedLeft,
            ARROW_MARGIN,
            tooltipRect.width - ARROW_MARGIN,
          )
        : undefined;
    const arrowTop =
      placement === 'right' || placement === 'left'
        ? clamp(
            triggerRect.top + triggerRect.height / 2 - clampedTop,
            ARROW_MARGIN,
            tooltipRect.height - ARROW_MARGIN,
          )
        : undefined;

    setPosition({
      top: clampedTop,
      left: clampedLeft,
      placement,
      arrowLeft,
      arrowTop,
    });
  }, [anchor, offset, preferredPlacement, sideOffset]);

  useLayoutEffect(() => {
    if (!isVisible) return;

    updatePosition();
  }, [content, isVisible, updatePosition]);

  useEffect(() => {
    if (!isVisible) return;

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isVisible, updatePosition]);

  useEffect(() => {
    return clearCloseTimer;
  }, [clearCloseTimer]);

  // Custom native trigger (e.g. a map building button) preserves geometry/focus/click.
  const triggerProps: HTMLAttributes<HTMLElement> & {ref: RefCallback<HTMLElement>} = {
    ...rest,
    ref: node => {triggerRef.current=node;},
    className: renderTrigger ? className : clsx(styles.trigger, className),
    'aria-describedby': isVisible ? tooltipId : undefined,
    onMouseEnter: event => {onMouseEnter?.(event);if(anchor==='cursor')cursorRef.current={x:event.clientX,y:event.clientY};openTooltip();},
    onMouseLeave: event => {onMouseLeave?.(event);cursorRef.current=null;closeTooltip();},
    onMouseMove: event => {onMouseMove?.(event);if(anchor==='cursor'){cursorRef.current={x:event.clientX,y:event.clientY};if(isVisible)updatePosition();}},
    onFocus: event=>{onFocus?.(event);openTooltip();},
    onBlur: event=>{onBlur?.(event);closeTooltip();},
  };
  return (
    <>
      {renderTrigger ? renderTrigger(triggerProps) : <span {...triggerProps}>{children}</span>}

      {isVisible
        ? ReactDOM.createPortal(
            <div
              ref={tooltipRef}
              id={tooltipId}
              role="tooltip"
              data-cursor-arrow={anchor === 'cursor' ? position.cursorArrowSide : undefined}
              className={clsx(
                styles.tooltip,
                styles[position.placement],
                anchor === 'cursor' && styles.cursorTooltip,
                tooltipClassName,
              )}
              style={{
                top: position.top,
                left: position.left,
                '--cursor-arrow-offset': position.cursorArrowOffset !== undefined ? `${position.cursorArrowOffset}px` : undefined,
                maxWidth: anchor === 'cursor' ? Math.min(maxWidth, Math.max(0, window.innerWidth - VIEWPORT_MARGIN * 2)) : maxWidth,
              } as CSSProperties}
              onMouseEnter={openTooltip}
              onMouseLeave={closeTooltip}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export default Tooltip;
