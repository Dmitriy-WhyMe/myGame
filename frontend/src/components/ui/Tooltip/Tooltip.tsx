import {
  HTMLAttributes,
  ReactNode,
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
}

interface TooltipProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'content'> {
  children: ReactNode;
  content: ReactNode;
  closeDelay?: number;
  disabled?: boolean;
  maxWidth?: number;
  offset?: number;
  preferredPlacement?: TooltipPlacement;
  sideOffset?: number;
  tooltipClassName?: string;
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
  sideOffset = 40,
  tooltipClassName,
  className,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  ...rest
}: TooltipProps) {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof window.setTimeout> | null>(null);
  const [isOpen, setIsOpen] = useState(false);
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
  }, [offset, preferredPlacement, sideOffset]);

  useLayoutEffect(() => {
    if (!isOpen) return;

    updatePosition();
  }, [content, isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    return clearCloseTimer;
  }, [clearCloseTimer]);

  return (
    <>
      <span
        ref={triggerRef}
        className={clsx(styles.trigger, className)}
        aria-describedby={isOpen ? tooltipId : undefined}
        {...rest}
        onMouseEnter={(event) => {
          onMouseEnter?.(event);
          openTooltip();
        }}
        onMouseLeave={(event) => {
          onMouseLeave?.(event);
          closeTooltip();
        }}
        onFocus={(event) => {
          onFocus?.(event);
          openTooltip();
        }}
        onBlur={(event) => {
          onBlur?.(event);
          closeTooltip();
        }}
      >
        {children}
      </span>

      {isOpen && content != null
        ? ReactDOM.createPortal(
            <div
              ref={tooltipRef}
              id={tooltipId}
              role="tooltip"
              className={clsx(
                styles.tooltip,
                styles[position.placement],
                tooltipClassName,
              )}
              style={{
                top: position.top,
                left: position.left,
                maxWidth,
              }}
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
