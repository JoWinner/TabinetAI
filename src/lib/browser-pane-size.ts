import type { Column } from '@/types/tabinet';

// These are preview proportions, not overrides of the guest's device viewport.
const deviceSizes = { mobile: [390, 844], tablet: [820, 1180], laptop: [1366, 768], desktop: [1600, 1000] };

export function browserPaneSize(column: Pick<Column, 'width' | 'height' | 'deviceView'>, availableHeight: number, chromeHeight: number) {
  const height = column.height || Math.max(320, availableHeight);
  if (!column.deviceView) return { width: column.width || 360, height };
  const [pageWidth, pageHeight] = deviceSizes[column.deviceView];
  const ratio = pageWidth / pageHeight;
  const width = column.width || Math.max(280, Math.round((height - chromeHeight) * ratio) + 2);
  return {
    width,
    height: column.height || Math.max(320, Math.round((width - 2) / ratio) + chromeHeight),
  };
}
