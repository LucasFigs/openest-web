// src/pages/Register/Step3.jsx — foto e tipo de perfil.
import React, { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';

// Mesmo limite da tela de perfil (EditProfile).
const MAX_SIZE_MB = 5;

const Step3PhotoStatus = ({ back, update, data, submit, enviando = false }) => {
  const inputRef = useRef(null);
  // Prévia por URL de objeto: leve e liberada quando a foto muda.
  const [preview, setPreview] = useState(() => (data.photo ? URL.createObjectURL(data.photo) : null));
  const [photoError, setPhotoError] = useState('');

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite escolher a mesma foto de novo
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Selecione um arquivo de imagem válido.');
      return;
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setPhotoError(`A imagem deve ter no máximo ${MAX_SIZE_MB}MB.`);
      return;
    }
    setPhotoError('');
    update({ photo: file });
    setPreview(URL.createObjectURL(file));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!enviando) submit();
  };

  return (
    <form className="step-form" onSubmit={handleSubmit}>
      <h1 className="register-title">Quase lá</h1>

      <div className="register-photo">
        <button
          type="button"
          className={`photo-upload-card ${preview ? 'has-photo' : ''}`}
          onClick={() => inputRef.current?.click()}
          aria-label={preview ? 'Trocar foto de perfil' : 'Adicionar foto de perfil'}
        >
          {preview ? (
            // Classe própria: ".photo-preview" é a prévia em TELA CHEIA do chat
            // (position: fixed) e, com o CSS global, cobria o botão "Criar conta".
            <img src={preview} alt="" className="register-photo-preview" data-testid="register-photo-preview" />
          ) : (
            <span className="upload-placeholder">
              <Camera size={26} aria-hidden="true" />
              Adicionar foto
            </span>
          )}
        </button>
        {photoError ? (
          <span className="error-msg" role="alert">{photoError}</span>
        ) : (
          <span className="register-photo-hint">
            {preview ? 'Toque na foto para trocar.' : 'Perfis com foto recebem mais curtidas.'}
          </span>
        )}
        <input
          ref={inputRef}
          id="photoInput"
          type="file"
          accept="image/*"
          onChange={handlePhotoChange}
          hidden
        />
      </div>

      <div className="register-field">
        <label htmlFor="reg-tipo">Como você se identifica?</label>
        <select
          id="reg-tipo"
          value={data.relationshipStatus}
          onChange={(e) => update({ relationshipStatus: e.target.value })}
        >
          <option value="individual">Indivíduo</option>
          <option value="couple">Casal</option>
        </select>
      </div>

      <div className="button-group">
        <button type="button" className="btn-secondary" onClick={back} disabled={enviando}>Voltar</button>
        <button type="submit" className="btn-primary" disabled={enviando}>
          {enviando ? 'Criando conta...' : 'Criar conta'}
        </button>
      </div>
    </form>
  );
};

export default Step3PhotoStatus;
