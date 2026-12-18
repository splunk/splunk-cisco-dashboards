import type { LatLngBounds, Map as LeafletMap } from "leaflet";

// Reserve space for the site markers, the label padding used by fitBounds,
// the panel borders and the splitter. Do not overwrite the saved split when
// opening Ask AI temporarily narrows the workspace.
export const MIN_METRICS_SHARE = 35;
export const MAX_METRICS_SHARE = 80;
const MAP_AND_SPLITTER_PX = 416;
export function maxMetricsShare(width: number): number {
  if (width <= 0) {
    return MAX_METRICS_SHARE;
  }
  const remaining = Math.floor(100 * (1 - MAP_AND_SPLITTER_PX / width));
  return Math.max(MIN_METRICS_SHARE, Math.min(MAX_METRICS_SHARE, remaining));
}

/**
 * Fit an automatic view to its panel until the operator navigates. A dock or
 * splitter can resize this element without firing a window resize event.
 */
export function observeTopologyViewport(
  map: LeafletMap,
  minZoom: number,
  sites?: LatLngBounds,
): () => void {
  const container = map.getContainer();
  let frame = 0;
  let width = 0;
  let height = 0;
  let navigating = false;
  let resizing = false;

  const onMoveStart = () => {
    if (!resizing) {
      navigating = true;
    }
  };

  const resize = () => {
    frame = 0;
    const { clientWidth, clientHeight } = container;
    if (!clientWidth || !clientHeight ||
        (width === clientWidth && height === clientHeight)) {
      return;
    }
    width = clientWidth;
    height = clientHeight;
    resizing = true;
    try {
      // Leaflet's pan option holds the geographic center through a resize.
      map.invalidateSize({ animate: false, pan: true });
      if (sites && !navigating) {
        // Allow space for marker names. A narrow column may need one or
        // more levels below the normal minimum. Use Leaflet's projected
        // fit and relax the zoom floor only as far as that view needs.
        map.setMinZoom(0);
        try {
          map.fitBounds(sites, {
            padding: [Math.min(68, width / 4), Math.min(64, height / 4)],
            animate: false,
            maxZoom: 9,
          });
        } finally {
          map.setMinZoom(Math.min(minZoom, map.getZoom()));
        }
      }
    } finally {
      resizing = false;
    }
  };

  const schedule = () => {
    if (!frame) {
      frame = window.requestAnimationFrame(resize);
    }
  };
  if (!sites) {
    map.setMinZoom(minZoom);
  }
  map.on("movestart", onMoveStart);
  const observer = new ResizeObserver(schedule);
  observer.observe(container);
  schedule();
  return () => {
    observer.disconnect();
    map.off("movestart", onMoveStart);
    if (frame) {
      window.cancelAnimationFrame(frame);
    }
  };
}
