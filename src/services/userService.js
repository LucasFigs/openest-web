import api from './api';

export const UPLOAD_TIMEOUT_MS = 30000;

const userService = {
  getProfile: async () => {
    const response = await api.get('/users/perfil');
    return response.data;
  },

  // Troca de senha estando logado: { currentPassword, newPassword }.
  changePassword: async (data) => {
    const response = await api.patch('/users/change-password', data);
    return response.data;
  },

  updateProfile: async (data) => {
    const response = await api.put('/users/perfil', data);
    return response.data;
  },

  uploadPhoto: async (file) => {
    const { url } = await userService.uploadGalleryPhoto(file);
    return url;
  },

  // Envia a foto (API → Cloudinary → banco) e devolve { url, photos }: a API já
  // grava a foto na galeria (na posição 0) e devolve a lista salva.
  // 30 s: upload + Cloudinary passando pelo túnel pode demorar.
  uploadGalleryPhoto: async (file) => {
    const formData = new FormData();
    formData.append('image', file);
    const response = await api.post('/users/upload-photo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: UPLOAD_TIMEOUT_MS,
    });
    const data = response.data || {};
    if (!data.url) throw new Error('Upload sem URL na resposta da API.');
    return {
      url: data.url,
      photos: Array.isArray(data.photos) ? data.photos.filter(Boolean) : null,
    };
  },

  // Modo Discreto (T022): PATCH altera só a flag modo_discreto no banco.
  // Com ele ligado, nem você nem o outro participante veem os checks azuis
  // de "visualizada" nas conversas.
  setDiscreteMode: async (value) => {
    const response = await api.patch('/users/perfil', { modo_discreto: !!value });
    return response.data;
  },

  // Nova função adicionada
  deleteAccount: async () => {
    return await api.delete('/users/conta');
  },
};

export default userService;