import { api } from './api.js';

function path(type, id) {
  if (!['occasions', 'albums', 'mini-events'].includes(type)) {
    throw new Error('Invalid storage type.');
  }

  return `/storage/${type}/${encodeURIComponent(id)}/image`;
}

export const storageService = {
  async upload(type, id, image) {
    const blob = image instanceof Blob
      ? image
      : await fetch(image).then(r => r.blob());

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(blob.type)) {
      throw new Error('Unsupported image format.');
    }

    if (blob.size > 5 * 1024 * 1024) {
      throw new Error('Image exceeds 5 MB.');
    }

    const form = new FormData();

    form.append('image', blob, 'catalog-image');

    const response = await api.post(path(type, id), form);

    return response.data;
  },

  async get(type, id) {
    const response = await api.get(path(type, id));

    return response.data;
  }
};
