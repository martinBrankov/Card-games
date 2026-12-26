import versions from './rabbit-models.json';

/**
 * The address of one 3D file of „Супер Заек“. It carries the file's own version (the start of its SHA-256), so a browser
 * that kept an older model never pairs it with newer code. `packs.test.ts` finds a version that was not renewed.
 */
export const rabbitModel = (folder: string, file: keyof typeof versions) => `${folder}${file}?v=${versions[file]}`;
