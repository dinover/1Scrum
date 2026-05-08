import { useState, useEffect, useRef } from 'react';
import ConfirmModal from '../../../shared/components/ConfirmModal';

function Card({ card, socket, roomId, columnId, currentUser, currentUserId, isLeader }) {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(card.text);
  const [editImage, setEditImage] = useState(card.image || null);
  const [editImageUrl, setEditImageUrl] = useState('');
  const [isLoadingImage, setIsLoadingImage] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const fileInputRef = useRef(null);
  const [hasVoted, setHasVoted] = useState({
    up: card.votes?.up?.includes(currentUserId) || false,
    down: card.votes?.down?.includes(currentUserId) || false
  });

  useEffect(() => {
    setHasVoted({
      up: card.votes?.up?.includes(currentUserId) || false,
      down: card.votes?.down?.includes(currentUserId) || false
    });
  }, [card.votes, currentUserId]);

  const isAuthor = card.authorId === currentUserId;
  const upVotes = card.votes?.up?.length || 0;
  const downVotes = card.votes?.down?.length || 0;

  const handleVote = (voteType) => {
    const currentVote = hasVoted.up ? 'up' : hasVoted.down ? 'down' : null;
    if (currentVote === voteType) {
      socket.emit('vote-card', { roomId, columnId, cardId: card.id, voteType: null });
      setHasVoted({ up: false, down: false });
    } else {
      socket.emit('vote-card', { roomId, columnId, cardId: card.id, voteType });
      setHasVoted({ up: voteType === 'up', down: voteType === 'down' });
    }
  };

  const isValidImageUrl = (url) => {
    try {
      const urlObj = new URL(url);
      const pathname = urlObj.pathname.toLowerCase();
      return ['.jpg','.jpeg','.png','.gif','.webp','.svg','.bmp'].some(ext => pathname.endsWith(ext)) ||
        url.includes('giphy.com') || url.includes('tenor.com') || url.includes('imgur.com') ||
        url.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?|$)/i);
    } catch { return false; }
  };

  const optimizeImage = (blob) => new Promise((resolve) => {
    if (blob.type === 'image/gif') {
      if (blob.size > 2 * 1024 * 1024) { resolve({ error: 'GIF muy grande (máx 2MB)' }); return; }
      resolve({ blob });
      return;
    }
    if (blob.size > 5 * 1024 * 1024) { resolve({ error: 'Imagen muy grande (máx 5MB)' }); return; }
    if (blob.size > 3 * 1024 * 1024) {
      const img = new Image(); const canvas = document.createElement('canvas');
      const url = URL.createObjectURL(blob);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (width > 1920) { height = height * 1920 / width; width = 1920; }
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        canvas.toBlob(opt => resolve({ blob: opt && opt.size < blob.size ? opt : blob }), blob.type, 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve({ blob }); };
      img.src = url;
    } else { resolve({ blob }); }
  });

  const fileToBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const loadImageFromUrl = async (url) => {
    let timeoutId;
    try {
      setIsLoadingImage(true);
      const timeout = new Promise((_, rej) => { timeoutId = setTimeout(() => rej(new Error('Timeout')), 10000); });
      const res = await Promise.race([fetch(url, { mode: 'cors', cache: 'no-cache' }).catch(() => fetch(url, { mode: 'no-cors', cache: 'no-cache' })), timeout]);
      clearTimeout(timeoutId);
      if (!res.ok && res.status !== 0) throw new Error('No se pudo cargar');
      const blob = await res.blob();
      if (!blob.type.startsWith('image/') && blob.type !== 'application/octet-stream') throw new Error('No es una imagen');
      if (blob.size === 0) throw new Error('Imagen vacía');
      const opt = await optimizeImage(blob);
      if (opt.error) throw new Error(opt.error);
      const base64 = await fileToBase64(opt.blob);
      if (base64.length > 2000000) throw new Error('Imagen muy grande');
      return base64;
    } catch (e) { console.warn('Error cargando imagen:', e.message); return null; }
    finally { setIsLoadingImage(false); }
  };

  const processImage = async (file) => {
    if (!file.type.startsWith('image/')) return null;
    const opt = await optimizeImage(file);
    if (opt.error) { console.warn(opt.error); return null; }
    const base64 = await fileToBase64(opt.blob);
    if (base64.length > 2000000) { console.warn('Imagen muy grande'); return null; }
    return base64;
  };

  const handleImageUrlChange = async (e) => {
    const url = e.target.value.trim();
    setEditImageUrl(url);
    if (!url) { setEditImage(null); return; }
    if (isValidImageUrl(url)) {
      const base64 = await loadImageFromUrl(url);
      setEditImage(base64 || null);
    }
  };

  const handlePaste = async (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const text = e.clipboardData.getData('text');
    if (text && isValidImageUrl(text)) {
      e.preventDefault();
      setEditImageUrl(text);
      setTimeout(async () => { const b = await loadImageFromUrl(text); if (b) setEditImage(b); }, 0);
      return;
    }
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        e.preventDefault();
        const b = await processImage(items[i].getAsFile());
        if (b) setEditImage(b);
        break;
      }
    }
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (file) { const b = await processImage(file); if (b) setEditImage(b); }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSave = () => {
    if ((editText.trim() || editImage) && (editText.trim() !== card.text || editImage !== (card.image || null))) {
      socket.emit('update-card', { roomId, columnId, cardId: card.id, text: editText.trim() || '', image: editImage || null });
    }
    setIsEditing(false);
  };

  const handleCancel = () => { setEditText(card.text); setEditImage(card.image || null); setEditImageUrl(''); setIsEditing(false); };
  const handleDelete = () => { socket.emit('delete-card', { roomId, columnId, cardId: card.id }); setShowDeleteConfirm(false); };

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 hover:shadow-medium transition-all duration-200 hover:border-violet-200 dark:hover:border-violet-600">
      {isEditing ? (
        <div>
          <textarea value={editText} onChange={(e) => setEditText(e.target.value)} onPaste={handlePaste}
            className="w-full px-4 py-3 border-2 border-gray-200 dark:border-gray-600 rounded-2xl resize-none focus:ring-2 focus:ring-violet-500 focus:border-violet-500 mb-3 text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700 placeholder-gray-400 transition-all duration-200 cursor-text"
            rows="3" autoFocus placeholder="Puedes pegar imágenes aquí..." />
          <div className="mb-3 relative">
            <input type="text" value={editImageUrl} onChange={handleImageUrlChange}
              className="w-full px-4 py-2.5 border-2 border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-violet-500 focus:border-violet-500 transition-all duration-200 text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700 placeholder-gray-400 text-sm"
              placeholder="🔗 URL de imagen/GIF" />
            {isLoadingImage && <div className="absolute right-3 top-1/2 -translate-y-1/2"><div className="w-5 h-5 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" /></div>}
          </div>
          {editImage && (
            <div className="mb-3 relative inline-block max-w-full">
              <img src={editImage} alt="Vista previa" className="max-w-full h-auto rounded-xl border-2 border-gray-200 max-h-48 object-contain" />
              <button type="button" onClick={() => { setEditImage(null); setEditImageUrl(''); }} className="absolute top-2 right-2 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs hover:bg-red-600 shadow-md">✕</button>
            </div>
          )}
          <div className="mb-3">
            <button type="button" onClick={() => fileInputRef.current?.click()} className="px-3 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200 text-sm font-semibold">
              🖼️ {editImage ? 'Cambiar imagen' : 'Agregar imagen/GIF'}
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelect} className="hidden" />
          </div>
          <div className="flex gap-2">
            <button onClick={handleSave} disabled={!editText.trim() && !editImage} className="flex-1 px-4 py-2 bg-gradient-to-r from-green-500 to-green-600 text-white rounded-2xl hover:from-green-600 hover:to-green-700 transition-all duration-200 text-sm font-semibold shadow-soft disabled:opacity-50 disabled:cursor-not-allowed">Guardar</button>
            <button onClick={handleCancel} className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-2xl hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200 text-sm font-semibold">Cancelar</button>
          </div>
        </div>
      ) : (
        <>
          <div onClick={() => isAuthor && setIsEditing(true)} className={`cursor-pointer mb-4 ${isAuthor ? 'hover:opacity-80 transition-opacity' : ''}`}>
            {card.text && <p className="text-gray-800 dark:text-gray-100 whitespace-pre-wrap leading-relaxed font-medium select-text mb-3">{card.text}</p>}
            {card.image && <img src={card.image} alt="Card image" className="max-w-full h-auto rounded-xl border-2 border-gray-200 dark:border-gray-600 max-h-64 object-contain w-full" />}
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-gray-700">
            <div className="flex items-center gap-2">
              <button onClick={() => handleVote('up')} className={`px-3 py-1.5 rounded-xl text-sm font-semibold transition-all duration-200 shadow-soft ${hasVoted.up ? 'bg-gradient-to-r from-green-500 to-green-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-green-100 dark:hover:bg-green-900/30 hover:text-green-700'}`}>
                👍 {upVotes > 0 && <span className="ml-1">{upVotes}</span>}
              </button>
              <button onClick={() => handleVote('down')} className={`px-3 py-1.5 rounded-xl text-sm font-semibold transition-all duration-200 shadow-soft ${hasVoted.down ? 'bg-gradient-to-r from-red-500 to-red-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-red-100 dark:hover:bg-red-900/30 hover:text-red-700'}`}>
                👎 {downVotes > 0 && <span className="ml-1">{downVotes}</span>}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500 dark:text-gray-400 font-medium bg-gray-50 dark:bg-gray-700 px-2 py-1 rounded-lg">{card.author}</span>
              {isAuthor && <button onClick={() => setShowDeleteConfirm(true)} className="px-2 py-1 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-xl text-xs hover:from-red-600 hover:to-red-700 transition-all duration-200 shadow-soft">✕</button>}
            </div>
          </div>
          {isAuthor && <p className="text-xs text-gray-400 dark:text-gray-500 mt-2 text-center">💡 Click para editar</p>}
        </>
      )}
      <ConfirmModal isOpen={showDeleteConfirm} onClose={() => setShowDeleteConfirm(false)} onConfirm={handleDelete} title="Eliminar Card" message="¿Eliminar esta card? No se puede deshacer." />
    </div>
  );
}

export default Card;
