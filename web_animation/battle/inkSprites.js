// Keep static URLs visible to both Vite and the Bot's module loader.
import { inkAsset } from './inkAssets.js';

export const flourish = inkAsset('judge-flourish', new URL('./assets/ink-judge-flourish.png', import.meta.url));
export const heartLotus = inkAsset('heart-lotus', new URL('./assets/ink-heart-lotus.png', import.meta.url));

export function waitForInkSprites() {
    return Promise.all([flourish, heartLotus].map(image => {
        if (!image || image.complete) return;
        if (image.decode) return image.decode().catch(() => {});
        return new Promise(resolve => {
            image.addEventListener('load', resolve, {once:true});
            image.addEventListener('error', resolve, {once:true});
        });
    }));
}
