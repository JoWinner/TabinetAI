import type { WebContents } from 'electron';

/** Generated previews may display active document formats; they never own the app window. */
export function protectAppNavigation(contents:WebContents):void {
  contents.on('will-navigate',event=>event.preventDefault());
  contents.setWindowOpenHandler(()=>({action:'deny'}));
}
