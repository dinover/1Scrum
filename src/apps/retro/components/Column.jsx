import { useState, useRef } from 'react';
import Card from './Card';
import ConfirmModal from '../../../shared/components/ConfirmModal';

function Column({ column, socket, roomId, currentUser, currentUserId, isLeader, timerActive, onUpdateTitle, onDelete, onSort, onDragStart, onDragEnd, onDragOver, onDrop }) {
  const [title, setTitle] = useState(column.title);
  const [showAddCard, setShowAddCard] = useState(false);
  const [newCardText, setNewCardText] = useState('');
  const [cardImage, setCardImage] = useState(null);
  const [imageUrl, setImageUrl] = useState('');
  const [isLoadingImage, setIsLoadingImage] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const fileInputRef = useRef(null);

  const handleTitleBlur = () => {
    if (title.trim() && title !== column.title && isLeader) onUpdateTitle(column.id, title.trim());
    else setTitle(column.title);
  };

  const isValidImageUrl = (url) => {
    try {
      const pathname = new URL(url).pathname.toLowerCase();
      return ['.jpg','.jpeg','.png','.gif','.webp','.svg','.bmp'].some(ext => pathname.endsWith(ext)) ||
        url.includes('giphy.com') || url.includes('tenor.com') || url.includes('imgur.com') ||
        url.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?|$)/i);
    } catch { return false; }
  };

  const optimizeImage = (blob) => new Promise((resolve) => {
    if (blob.type === 'image/gif') { if (blob.size > 2097152) { resolve({ error: 'GIF muy grande (máx 2MB)' }); return; } resolve({ blob }); return; }
    if (blob.size > 5242880) { resolve({ error: 'Imagen muy grande (máx 5MB)' }); return; }
    if (blob.size > 3145728) {
      const img = new Image(); const canvas = document.createElement('canvas'); const burl = URL.createObjectURL(blob);
      img.onload = () => { URL.revokeObjectURL(burl); let { width, height } = img; if (width > 1920) { height = height * 1920 / width; width = 1920; } canvas.width = width; canvas.height = height; canvas.getContext('2d').drawImage(img, 0, 0, width, height); canvas.toBlob(opt => resolve({ blob: opt && opt.size < blob.size ? opt : blob }), blob.type, 0.85); };
      img.onerror = () => { URL.revokeObjectURL(burl); resolve({ blob }); };
      img.src = burl;
    } else { resolve({ blob }); }
  });

  const fileToBase64 = (file) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(file); });

  const loadImageFromUrl = async (url) => {
    let tid;
    try {
      setIsLoadingImage(true);
      const timeout = new Promise((_, rej) => { tid = setTimeout(() => rej(new Error('Timeout')), 10000); });
      const res = await Promise.race([fetch(url, { mode: 'cors', cache: 'no-cache' }).catch(() => fetch(url, { mode: 'no-cors', cache: 'no-cache' })), timeout]);
      clearTimeout(tid);
      if (!res.ok && res.status !== 0) throw new Error('No se pudo cargar');
      const blob = await res.blob();
      if (!blob.type.startsWith('image/') && blob.type !== 'application/octet-stream') throw new Error('No es imagen');
      if (blob.size === 0) throw new Error('Imagen vacía');
      const opt = await optimizeImage(blob);
      if (opt.error) throw new Error(opt.error);
      const base64 = await fileToBase64(opt.blob);
      if (base64.length > 2000000) throw new Error('Muy grande');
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
    setImageUrl(url);
    if (!url) { setCardImage(null); return; }
    if (isValidImageUrl(url)) { const b = await loadImageFromUrl(url); setCardImage(b || null); }
  };

  const handlePaste = async (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const text = e.clipboardData.getData('text');
    if (text && isValidImageUrl(text)) { e.preventDefault(); const b = await loadImageFromUrl(text); if (b) { setCardImage(b); setImageUrl(text); } return; }
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) { e.preventDefault(); const b = await processImage(items[i].getAsFile()); if (b) setCardImage(b); break; }
    }
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (file) { const b = await processImage(file); if (b) setCardImage(b); }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDrop = async (e) => {
    e.preventDefault(); e.stopPropagation(); setIsDragging(false);
    const files = e.dataTransfer?.files;
    if (files?.length > 0) { const b = await processImage(files[0]); if (b) { setCardImage(b); setShowAddCard(true); } }
  };

  const handleAddCard = async (e) => {
    e.preventDefault();
    if (newCardText.trim() || cardImage) {
      socket.emit('add-card', { roomId, columnId: column.id, text: newCardText.trim() || '', image: cardImage || null, anonymous: isAnonymous });
      setNewCardText(''); setCardImage(null); setImageUrl(''); setIsAnonymous(false); setShowAddCard(false);
    }
  };

  const handleCancel = () => { setShowAddCard(false); setNewCardText(''); setCardImage(null); setImageUrl(''); setIsAnonymous(false); };

  const visibleCards = column.cards.filter(card => card.status === 'confirmed');

  return (
    <div
      className={`bg-white dark:bg-gray-800 rounded-3xl shadow-medium p-6 border border-gray-100 dark:border-gray-700 hover:shadow-large transition-all duration-200 ${isLeader ? 'cursor-move' : ''}`}
      draggable={isLeader}
      onDragStart={onDragStart} onDragEnd={onDragEnd} onDragOver={onDragOver} onDrop={onDrop}
      style={{ minWidth: '350px', maxWidth: '350px' }}
    >
      {/* Header */}
      <div className="mb-5 pb-4 border-b border-gray-100 dark:border-gray-700 relative">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div className="flex-1 min-w-0 pr-10">
            {isLeader
              ? <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={handleTitleBlur} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); else if (e.key === 'Escape') { setTitle(column.title); e.target.blur(); } }} className="w-full text-2xl font-bold text-gray-800 dark:text-gray-100 bg-transparent border-none focus:outline-none focus:ring-2 focus:ring-violet-500 rounded-xl px-3 py-2 transition-all duration-200" />
              : <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100">{column.title}</h2>
            }
          </div>
          {isLeader && <button onClick={() => setShowDeleteConfirm(true)} className="absolute top-0 right-0 px-2 py-1 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-lg text-xs hover:from-red-600 hover:to-red-700 transition-all duration-200 shadow-soft">✕</button>}
        </div>
        {isLeader && (
          <button onClick={() => onSort(column.id)} className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-xs hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200 shadow-soft whitespace-nowrap">
            ⭐ Más votados
          </button>
        )}
      </div>

      {/* Add card */}
      {(timerActive || showAddCard) && (
        <div className="mb-5">
          {!showAddCard
            ? <button onClick={() => setShowAddCard(true)} className="w-full px-5 py-3 bg-gradient-to-r from-violet-50 to-purple-50 dark:from-violet-900/30 dark:to-purple-900/30 text-violet-700 dark:text-violet-300 rounded-2xl hover:from-violet-100 hover:to-purple-100 dark:hover:from-violet-900/40 dark:hover:to-purple-900/40 transition-all duration-200 font-semibold shadow-soft border border-violet-100 dark:border-violet-800">
                + Agregar Card
              </button>
            : (
              <form onSubmit={handleAddCard} className="space-y-3" onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); }} onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); }} onDrop={handleDrop}>
                {!timerActive && (
                  <p className="text-xs text-yellow-700 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-xl px-3 py-2 text-center">
                    ⏱️ Tiempo terminado — podés enviar tu card
                  </p>
                )}
                {/* el foco se marca en el contenedor (focus-within) para que cubra todo el bloque */}
                <div className={`border-2 rounded-2xl overflow-hidden transition-all duration-200 focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-500/30 ${isDragging ? 'border-violet-500 bg-violet-50 dark:bg-violet-900/20' : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700'}`}>
                  <textarea value={newCardText} onChange={(e) => setNewCardText(e.target.value)} onPaste={handlePaste}
                    className="block w-full px-4 py-3 border-none resize-none focus:ring-0 focus:outline-none text-gray-800 dark:text-gray-100 bg-transparent placeholder-gray-400 cursor-text"
                    placeholder={isDragging ? "Suelta la imagen aquí..." : "Escribe tu card aquí..."} rows="3" autoFocus />
                </div>
                {cardImage && (
                  <div className="px-4 pb-3 relative">
                    <div className="relative inline-block max-w-full">
                      <img src={cardImage} alt="Vista previa" className="max-w-full h-auto rounded-xl border-2 border-gray-200 dark:border-gray-600 max-h-48 object-contain" />
                      <button type="button" onClick={() => { setCardImage(null); setImageUrl(''); }} className="absolute top-2 right-2 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs hover:bg-red-600 shadow-md">✕</button>
                    </div>
                  </div>
                )}
                <div className="flex gap-2 flex-wrap">
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="px-3 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200 text-sm font-semibold">🖼️ Imagen</button>
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelect} className="hidden" />
                  <label className="flex items-center gap-1.5 px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-xl cursor-pointer select-none text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200">
                    <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} className="rounded" />
                    Anónimo
                  </label>
                  <button type="submit" disabled={!newCardText.trim() && !cardImage} className="flex-1 px-4 py-2.5 bg-gradient-to-r from-violet-700 to-violet-600 text-white rounded-2xl hover:from-violet-600 hover:to-violet-500 transition-all duration-200 font-semibold shadow-soft disabled:opacity-50 disabled:cursor-not-allowed">Agregar</button>
                  <button type="button" onClick={handleCancel} className="px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-2xl hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200 font-semibold">Cancelar</button>
                </div>
              </form>
            )
          }
        </div>
      )}

      {!timerActive && !isLeader && (
        <div className="mb-5 p-4 bg-gradient-to-r from-yellow-50 to-orange-50 dark:from-yellow-900/20 dark:to-orange-900/20 border border-yellow-200 dark:border-yellow-800 rounded-2xl shadow-soft">
          <p className="text-sm text-yellow-800 dark:text-yellow-300 text-center font-medium">⏱️ Esperá a que el Leader inicie el timer</p>
        </div>
      )}

      {/* Cards */}
      <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
        {visibleCards.length === 0
          ? <div className="text-center py-12"><div className="w-16 h-16 bg-gray-100 dark:bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-3"><span className="text-2xl">📝</span></div><p className="text-gray-500 dark:text-gray-400 text-sm font-medium">No hay cards aún.</p></div>
          : visibleCards.map(card => <Card key={card.id} card={card} socket={socket} roomId={roomId} columnId={column.id} currentUser={currentUser} currentUserId={currentUserId} isLeader={isLeader} />)
        }
      </div>

      <ConfirmModal isOpen={showDeleteConfirm} onClose={() => setShowDeleteConfirm(false)} onConfirm={() => { onDelete(column.id); setShowDeleteConfirm(false); }} title="Eliminar Columna" message="¿Eliminar esta columna? Se perderán todas las cards." />
    </div>
  );
}

export default Column;
