import React, { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../../contexts/AuthContext';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import userService from '../../services/userService';
import { ChevronLeft, ChevronRight, ImageOff, Loader2, Plus, Star, Trash2, X } from 'lucide-react';
import ConfirmDialog from '../Chat/components/ConfirmDialog';
import { avisar, mensagemDaApi } from '../../services/feedback';
import './EditProfile.css';

const calcularIdade = (birth_date) => {
  if (!birth_date) return '';
  const nascimento = new Date(birth_date);
  const hoje = new Date();
  let idade = hoje.getFullYear() - nascimento.getFullYear();
  const mesPassou =
    hoje.getMonth() > nascimento.getMonth() ||
    (hoje.getMonth() === nascimento.getMonth() && hoje.getDate() >= nascimento.getDate());
  if (!mesPassou) idade--;
  return idade;
};

const idadeParaBirthDate = (idade) => {
  if (!idade) return '';
  const anoNascimento = new Date().getFullYear() - parseInt(idade);
  return `${anoNascimento}-01-01`;
};

// T021 — limite da galeria de fotos de perfil (mesmo N do mobile e da API).
const MAX_PROFILE_PHOTOS = 6;

// Mensagem útil em vez de "verifique o console".
const mensagemErroFoto = (err, acao) => {
  const status = err?.response?.status;
  const doServidor = err?.response?.data?.error || err?.response?.data?.message;
  if (!err?.response) {
    return err?.code === 'ECONNABORTED'
      ? `O envio demorou demais. Tente ${acao} a foto de novo.`
      : `Sem conexão com o servidor. Tente ${acao} a foto de novo em instantes.`;
  }
  if (status === 401) return 'Sua sessão expirou. Entre de novo para continuar.';
  return doServidor || `Não foi possível ${acao} a foto.`;
};

const EditProfile = () => {
  const navigate = useNavigate();
  const { updateUser } = useContext(AuthContext);

  const [photos,      setPhotos]      = useState([]);
  const [activePhoto, setActivePhoto] = useState(0);
  const [isLoading,   setIsLoading]   = useState(true);
  const [isSaving,    setIsSaving]    = useState(false);
  // Foto escolhida para apagar (abre a confirmação no tema do app).
  const [fotoParaApagar, setFotoParaApagar] = useState(null);

  const [formData, setFormData] = useState({
    fullName:           '',
    age:                '',
    birth_date:         '',
    bio:                '',
    relationshipStatus: 'individual',
    gender:             '',
    discreteMode:       false,
  });

  useEffect(() => {
    const load = async () => {
      try {
        const data = await userService.getProfile();
        const idadeCalculada = calcularIdade(data.birth_date);

        setFormData({
          fullName:           data.name              || '',
          age:                idadeCalculada          || '',
          birth_date:         data.birth_date         || '',
          bio:                data.bio               || '',
          relationshipStatus: data.status_relacionamento || 'individual',
          gender:             data.gender            || '',
          discreteMode:       data.modo_discreto     || false,
        });

        // T021: a galeria ordenada vem em `photos`; `foto_url` é o fallback
        // dos perfis antigos (T020 — foto única).
        const fotosApi = Array.isArray(data.photos) ? data.photos.filter(Boolean) : [];
        if (fotosApi.length > 0) setPhotos(fotosApi);
        else if (data.foto_url) setPhotos([data.foto_url]);
      } catch (err) {
        console.error('Erro ao carregar perfil:', err?.response?.status, err?.response?.data);
        avisar.erro(mensagemDaApi(err, 'Erro ao carregar dados do perfil.'));
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, []);

  const handleAddPhoto = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const MAX_SIZE_MB = 5;
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      avisar.erro(`A imagem deve ter no máximo ${MAX_SIZE_MB}MB.`);
      return;
    }
    if (!file.type.startsWith('image/')) {
      avisar.erro('Selecione um arquivo de imagem válido.');
      return;
    }
    if (photos.length >= MAX_PROFILE_PHOTOS) {
      avisar.info(`Seu perfil permite no máximo ${MAX_PROFILE_PHOTOS} fotos.`);
      return;
    }

    let enviada = null;
    try {
      setIsSaving(true);
      // A API já grava a foto na galeria (na frente) e devolve a lista salva:
      // a tela mostra exatamente o que está no banco, sem precisar de F5.
      const { url, photos: salvas } = await userService.uploadGalleryPhoto(file);
      enviada = url;
      const noServidor = salvas && salvas.length ? salvas : [url, ...photos.filter((p) => p !== url)];
      aplicarFotos(noServidor, 0);

      // T021: no web a foto nova entra no FIM (sem virar a principal).
      const desejada = [...noServidor.filter((p) => p !== url), url];
      if (desejada.join('|') !== noServidor.join('|')) {
        try {
          const resp = await userService.updateProfile({ photos: desejada, foto_url: desejada[0] });
          aplicarFotos(resp?.user?.photos || desejada, desejada.length - 1);
        } catch (err) {
          // A foto foi salva; só a posição não. Sem alerta de erro falso.
          console.warn('Foto salva, mas a ordem não:', err?.response?.status, err?.response?.data);
        }
      }
    } catch (err) {
      console.error('Erro no upload:', err?.code, err?.response?.status, err?.response?.data);
      if (!enviada) avisar.erro(mensagemErroFoto(err, 'adicionar'));
    } finally {
      setIsSaving(false);
      e.target.value = '';
    }
  };

  // Aplica a galeria salva na tela e no usuário logado (barra lateral).
  const aplicarFotos = (lista, ativa = 0) => {
    setPhotos(lista);
    setActivePhoto(Math.min(Math.max(0, ativa), Math.max(0, lista.length - 1)));
    updateUser({ photos: lista, foto_url: lista[0] || null });
  };

  // T021 — persiste a nova ordem da galeria (posição 0 = foto principal).
  const savePhotoOrder = async (nextPhotos, nextActive = 0) => {
    try {
      setIsSaving(true);
      const resp = await userService.updateProfile({
        photos: nextPhotos,
        foto_url: nextPhotos[0] || null,
      });
      aplicarFotos(resp?.user?.photos || nextPhotos, nextActive);
    } catch (err) {
      console.error('Erro ao salvar a ordem das fotos:', err?.response?.status, err?.response?.data);
      avisar.erro('Não foi possível salvar a ordem das fotos.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleMovePhoto = (e, from, to) => {
    e.stopPropagation();
    if (to < 0 || to >= photos.length || from === to) return;
    const updated = [...photos];
    const [moved] = updated.splice(from, 1);
    updated.splice(to, 0, moved);
    savePhotoOrder(updated, to);
  };

  const handleSetMainPhoto = (e, index) => {
    e.stopPropagation();
    if (index === 0) return;
    const updated = [photos[index], ...photos.filter((_, i) => i !== index)];
    savePhotoOrder(updated, 0);
  };

  // Clique no X da foto: pede confirmação (modal no tema, sem window.confirm).
  const handleDeletePhoto = (e, index) => {
    e.stopPropagation(); // Evita clicar na miniatura sem querer
    if (photos.length <= 1) {
      avisar.info('Seu perfil precisa manter pelo menos uma foto.');
      return;
    }
    setFotoParaApagar(index);
  };

  const confirmarApagarFoto = async () => {
    const index = fotoParaApagar;
    if (index == null) return;
    try {
      setIsSaving(true);

      // T021: remove da lista e salva a ordem restante no backend
      // (em vez de zerar só o foto_url, como fazia a versão antiga).
      const updated = photos.filter((_, i) => i !== index);
      const resp = await userService.updateProfile({
        photos: updated,
        foto_url: updated[0] || null,
      });
      const salvas = resp?.user?.photos || updated;

      // Ajusta o carrossel para não quebrar a tela
      let ativa = activePhoto;
      if (activePhoto >= salvas.length) ativa = salvas.length - 1;
      else if (index < activePhoto) ativa = activePhoto - 1;
      aplicarFotos(salvas, ativa);
      setFotoParaApagar(null);
      avisar.sucesso('Foto apagada.');
    } catch (err) {
      console.error('Erro ao apagar foto:', err?.code, err?.response?.status, err?.response?.data);
      setFotoParaApagar(null);
      avisar.erro(mensagemErroFoto(err, 'apagar'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAgeChange = (e) => {
    const idade = e.target.value;
    setFormData(prev => ({
      ...prev,
      age:        idade,
      birth_date: idadeParaBirthDate(idade),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);

    const dataToSave = {
      name:                  formData.fullName,
      birth_date:            formData.birth_date,
      bio:                   formData.bio,
      status_relacionamento: formData.relationshipStatus,
      gender:                formData.gender.trim() || null,
      modo_discreto:         formData.discreteMode,
      // T021: a ordem da galeria é salva junto do perfil (posição 0 = principal)
      photos,
      foto_url:              photos[0] || null,
    };

    try {
      const resp = await userService.updateProfile(dataToSave);
      if (resp?.user) updateUser({ name: resp.user.name, photos: resp.user.photos, foto_url: resp.user.foto_url });
      avisar.sucesso('Perfil atualizado com sucesso!');
      navigate('/discovery');
    } catch (err) {
      console.error('Erro ao salvar:', err?.response?.status, err?.response?.data);
      // Mostra o motivo que a API deu (ex.: "O nome não pode ficar vazio.").
      avisar.erro(mensagemDaApi(err, 'Erro ao salvar alterações.'));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return <div className="loading-overlay">Sincronizando dados...</div>;

  return (
    <Motion.div
      className="profile-edit-wrapper"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
    >
      <div className="profile-edit-card">
        <header className="profile-edit-header">
          <h2>Editar perfil</h2>
          <button type="button" className="exit-button" onClick={() => navigate('/discovery')} aria-label="Fechar">
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <form className="profile-edit-body" onSubmit={handleSave}>

          <div className="column-left">
            <div className="image-container-3x4">
              {photos.length > 0 ? (
                <img src={photos[activePhoto]} alt="Foto do perfil" className="img-render-3x4" />
              ) : (
                <div className="img-placeholder"><ImageOff size={28} aria-hidden="true" /> Sem fotos</div>
              )}
            </div>

            <div className="image-info-below">
              <h3>{formData.fullName || 'Usuário'}, {formData.age || '?'}</h3>
            </div>

            <div className="carousel-mini-list">
              {photos.map((photo, index) => (
                <div
                  key={index}
                  className={`mini-item ${index === activePhoto ? 'active' : ''}`}
                  onClick={() => setActivePhoto(index)}
                >
                  <img src={photo} alt="Thumb" className="img-render-3x4" />

                  {index === 0 && (
                    <span className="main-photo-badge" title="Foto principal"><Star size={11} fill="currentColor" aria-hidden="true" /></span>
                  )}

                  <button type="button" className="remove-item-btn" onClick={(e) => handleDeletePhoto(e, index)} aria-label={`Remover foto ${index + 1}`}>
                    <X size={12} aria-hidden="true" />
                  </button>

                  {/* T021 — reordenar e definir a foto principal (posição 0) */}
                  <span className="photo-controls">
                    <button
                      type="button"
                      title="Mover para a esquerda"
                      disabled={index === 0}
                      onClick={(e) => handleMovePhoto(e, index, index - 1)}
                     aria-label="Mover para a esquerda"><ChevronLeft size={14} aria-hidden="true" /></button>
                    <button
                      type="button"
                      title="Definir como foto principal"
                      disabled={index === 0}
                      onClick={(e) => handleSetMainPhoto(e, index)}
                     aria-label="Definir como foto principal"><Star size={12} aria-hidden="true" /></button>
                    <button
                      type="button"
                      title="Mover para a direita"
                      disabled={index === photos.length - 1}
                      onClick={(e) => handleMovePhoto(e, index, index + 1)}
                     aria-label="Mover para a direita"><ChevronRight size={14} aria-hidden="true" /></button>
                  </span>
                </div>
              ))}

              {photos.length < MAX_PROFILE_PHOTOS && (
                <button
                  type="button"
                  className="add-item-btn"
                  onClick={() => document.getElementById('fileIn').click()}
                  title="Adicionar foto"
                  aria-label="Adicionar foto"
                >
                  {isSaving ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <Plus size={20} aria-hidden="true" />}
                </button>
              )}
            </div>

            <input
              id="fileIn"
              type="file"
              hidden
              onChange={handleAddPhoto}
              accept="image/jpeg,image/png,image/webp"
            />
          </div>

          <div className="column-right">
            <div className="input-field-premium">
              <label>Nome completo</label>
              <input
                type="text"
                required
                value={formData.fullName}
                onChange={e => setFormData({ ...formData, fullName: e.target.value })}
              />
            </div>

            <div className="input-field-row">
              <div className="input-field-premium">
                <label>Idade</label>
                <input
                  type="number"
                  min="18"
                  max="99"
                  value={formData.age}
                  onChange={handleAgeChange}
                  placeholder="Ex: 25"
                />
              </div>
            </div>

            <div className="input-field-premium">
              <label>Status de relacionamento</label>
              <select
                value={formData.relationshipStatus}
                onChange={e => setFormData({ ...formData, relationshipStatus: e.target.value })}
              >
                <option value="individual">Indivíduo</option>
                <option value="casal">Casal</option>
                <option value="grupo">Grupo</option>
              </select>
            </div>

            <div className="input-field-premium">
              <label htmlFor="edit-gender">Gênero</label>
              <input
                id="edit-gender"
                type="text"
                maxLength={40}
                value={formData.gender}
                onChange={e => setFormData({ ...formData, gender: e.target.value })}
                placeholder="Ex.: Mulher, Homem, Não-binário"
              />
            </div>

            <div className="input-field-premium">
              <label>Biografia</label>
              <textarea
                value={formData.bio}
                maxLength={300}
                onChange={e => setFormData({ ...formData, bio: e.target.value })}
                placeholder="Conte um pouco sobre você..."
              />
            </div>

            <div className="discrete-bar">
              <span>
                <strong>Modo Discreto</strong>
                <small>Oculta seu perfil e desliga os checks azuis de leitura para os dois lados.</small>
              </span>
              <label className="ui-switch-mini">
                <input
                  type="checkbox"
                  checked={formData.discreteMode}
                  onChange={e => setFormData({ ...formData, discreteMode: e.target.checked })}
                />
                <span className="ui-slider-mini"></span>
              </label>
            </div>

            <div className="form-action-buttons">
              <button type="submit" className="save-button-action" disabled={isSaving}>
                {isSaving ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </div>
          </div>

        </form>
      </div>
      <ConfirmDialog
        open={fotoParaApagar != null}
        Icon={Trash2}
        title="Apagar esta foto?"
        message="Ela sai do seu perfil na hora e não aparece mais para ninguém."
        confirmLabel="Apagar foto"
        busy={isSaving}
        onConfirm={confirmarApagarFoto}
        onCancel={() => { if (!isSaving) setFotoParaApagar(null); }}
      />
    </Motion.div>
  );
};

export default EditProfile;