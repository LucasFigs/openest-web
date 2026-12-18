// Foto de perfil de QUALQUER usuário (logado, match, membro…), num lugar só.
// A API e o AuthContext usam nomes diferentes conforme a rota; aqui eles são
// verificados em ordem:
//   avatar → avatar_url → photo_url/photoUrl → photos[0] (texto ou {url})
//   → foto_url → foto (perfil antigo / barra lateral)
// URL relativa ("/uploads/…") ganha o endereço da API; URL completa
// (ex.: https://res.cloudinary.com/…) passa sem alteração. Avatar gerado
// (ui-avatars) não é foto da pessoa: devolve null e a tela mostra as iniciais.
import { getApiUrl } from '../services/apiBase';

const texto = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

export function resolverUrlDeMidia(url) {
  const valor = texto(url);
  if (!valor || /ui-avatars\.com/i.test(valor)) return null;
  if (/^https?:\/\//i.test(valor)) return valor;
  if (valor.startsWith('/') && !valor.startsWith('//')) {
    const origem = String(getApiUrl() || '').replace(/\/+$/, '');
    return origem ? `${origem}${valor}` : valor;
  }
  return null;
}

export function getUserAvatar(user) {
  if (!user || typeof user !== 'object') return null;
  const primeiraFoto = Array.isArray(user.photos) && user.photos.length > 0
    ? (typeof user.photos[0] === 'string' ? user.photos[0] : user.photos[0]?.url)
    : null;
  const candidatas = [
    user.avatar,
    user.avatar_url,
    user.photo_url,
    user.photoUrl,
    primeiraFoto,
    user.foto_url,
    user.foto,
  ];
  for (const c of candidatas) {
    const url = resolverUrlDeMidia(c);
    if (url) return url;
  }
  return null;
}

export default getUserAvatar;
