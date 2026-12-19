'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { useData } from '@/components/DataProvider';
import { Sheet } from '@/components/Sheet';
import { uid } from '@/lib/store/seed';
import type { Category, List } from '@/lib/types';

const COLORS = ['#2F6F6A', '#4A6FA5', '#7A5BA8', '#D97B66', '#B08A4E', '#C9853C', '#3E9A86', '#5B7F4F', '#E0735A', '#6B6FA8', '#8A8F98'];
const EMOJIS = ['📝', '🛒', '🧺', '📚', '💼', '👨‍👩‍👧', '💳', '🩺', '🚀', '🎁', '✈️', '🌿', '🏡', '🐾', '🎉', '🏃'];

export default function ListsPage() {
  const [tab, setTab] = useState<'lists' | 'cats'>('lists');
  return (
    <>
      <PageHeader title="Listas" />
      <div className="seg" role="group" aria-label="Sección" style={{ marginBottom: 18 }}>
        <button aria-pressed={tab === 'lists'} onClick={() => setTab('lists')}>Mis listas</button>
        <button aria-pressed={tab === 'cats'} onClick={() => setTab('cats')}>Categorías</button>
      </div>
      {tab === 'lists' ? <Lists /> : <Categories />}
    </>
  );
}

function Lists() {
  const { snap, saveList, deleteList, saveItem, deleteItem, toast } = useData();
  const lists = [...snap.lists].sort((a, b) => a.position - b.position);
  const [selected, setSelected] = useState<string | null>(lists[0]?.id ?? null);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<List | null>(null);
  const list = lists.find((l) => l.id === selected) ?? lists[0];

  useEffect(() => {
    if (!list && lists[0]) setSelected(lists[0].id);
  }, [list, lists]);

  const items = useMemo(
    () => snap.list_items.filter((i) => i.list_id === list?.id).sort((a, b) => Number(a.done) - Number(b.done) || a.position - b.position),
    [snap.list_items, list?.id],
  );
  const doneCount = items.filter((i) => i.done).length;

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!list) return;
    // Permite pegar varios ítems separados por coma o línea
    const parts = text.split(/\n|,|;/).map((t) => t.trim()).filter(Boolean);
    const max = Math.max(0, ...items.map((i) => i.position));
    parts.forEach((t, i) => saveItem({ id: uid(), list_id: list.id, text: t.slice(0, 300), done: false, position: max + 1 + i }));
    setText('');
  }

  function clearDone() {
    items.filter((i) => i.done).forEach((i) => deleteItem(i.id));
    toast('Marcados eliminados');
  }

  return (
    <>
      <div className="chips scroll" style={{ marginBottom: 16 }}>
        {lists.map((l) => (
          <button key={l.id} className="chip" aria-pressed={l.id === list?.id} onClick={() => setSelected(l.id)}>
            <span aria-hidden>{l.icon}</span> {l.name}
            <span className="tiny" style={{ opacity: 0.7 }}>{snap.list_items.filter((i) => i.list_id === l.id && !i.done).length || ''}</span>
          </button>
        ))}
        <button className="chip" onClick={() => setEditing({ id: uid(), name: '', icon: '📝', color: COLORS[0], position: lists.length })}>
          <Plus size={16} /> Nueva lista
        </button>
      </div>

      {!list ? (
        <div className="card empty"><b>Aún no tienes listas</b>Crea una para las compras, la casa o lo que necesites.</div>
      ) : (
        <section className="card">
          <div className="section-head">
            <h2 className="h2"><span aria-hidden>{list.icon}</span> {list.name}</h2>
            <div className="row" style={{ gap: 2 }}>
              <button className="icon-btn sm" aria-label="Editar lista" onClick={() => setEditing(list)}><Pencil /></button>
            </div>
          </div>
          <form className="row" onSubmit={add} style={{ marginBottom: 6 }}>
            <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Agregar… (puedes separar con comas)" aria-label={`Agregar a ${list.name}`} />
            <button className="btn btn-primary" disabled={!text.trim()} aria-label="Agregar"><Plus /></button>
          </form>
          {items.length === 0 ? (
            <p className="muted small">Lista vacía.</p>
          ) : (
            <div className="items">
              {items.map((i) => (
                <div key={i.id} className={`item${i.done ? ' done' : ''}`} style={{ alignItems: 'center' }}>
                  <button className={`check${i.done ? ' on' : ''}`} aria-pressed={i.done} aria-label={i.done ? `Desmarcar ${i.text}` : `Marcar ${i.text}`} onClick={() => saveItem({ ...i, done: !i.done })}>
                    <Check strokeWidth={3} />
                  </button>
                  <span className="grow item-title" style={{ fontWeight: 550 }}>{i.text}</span>
                  <button className="icon-btn sm" aria-label={`Quitar ${i.text}`} onClick={() => deleteItem(i.id)}><X /></button>
                </div>
              ))}
            </div>
          )}
          {doneCount > 0 && (
            <button className="link-btn" style={{ marginTop: 8 }} onClick={clearDone}>Quitar los {doneCount} marcados</button>
          )}
        </section>
      )}

      {editing && (
        <ListEditor
          list={editing}
          isNew={!snap.lists.some((l) => l.id === editing.id)}
          onClose={() => setEditing(null)}
          onSave={(l) => {
            saveList(l);
            setSelected(l.id);
            setEditing(null);
          }}
          onDelete={() => {
            deleteList(editing.id);
            setEditing(null);
            setSelected(null);
          }}
        />
      )}
    </>
  );
}

function ListEditor({ list, isNew, onClose, onSave, onDelete }: { list: List; isNew: boolean; onClose: () => void; onSave: (l: List) => void; onDelete: () => void }) {
  const [l, setL] = useState(list);
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet
      title={isNew ? 'Nueva lista' : 'Editar lista'}
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button className="btn btn-danger" onClick={() => (confirm ? onDelete() : setConfirm(true))}>
              <Trash2 /> {confirm ? '¿Seguro?' : 'Eliminar'}
            </button>
          )}
          <button className="btn btn-primary grow" disabled={!l.name.trim()} onClick={() => onSave({ ...l, name: l.name.trim() })}>Guardar</button>
        </>
      }
    >
      <div className="stack">
        <div className="field">
          <label className="label" htmlFor="le-name">Nombre</label>
          <input id="le-name" className="input" value={l.name} onChange={(e) => setL({ ...l, name: e.target.value })} maxLength={60} placeholder="Ej: Regalos de Navidad" autoFocus />
        </div>
        <div className="field">
          <span className="label">Ícono</span>
          <div className="chips">
            {EMOJIS.map((e) => (
              <button key={e} className="chip" aria-pressed={l.icon === e} onClick={() => setL({ ...l, icon: e })} style={{ fontSize: '1.1rem' }} aria-label={`Ícono ${e}`}>{e}</button>
            ))}
          </div>
        </div>
        {confirm && <p className="small" style={{ color: 'var(--danger)' }}>Se eliminará la lista con todos sus ítems.</p>}
      </div>
    </Sheet>
  );
}

function Categories() {
  const { snap, saveCategory, deleteCategory } = useData();
  const [editing, setEditing] = useState<Category | null>(null);
  const cats = [...snap.categories].sort((a, b) => a.position - b.position);
  const count = (id: string) => snap.activities.filter((a) => a.category_id === id && a.status === 'pending').length;

  return (
    <>
      <p className="muted small" style={{ marginTop: 0 }}>Las categorías dan color a tus actividades en la agenda y el calendario.</p>
      <section className="card">
        <div className="items">
          {cats.map((c) => (
            <div key={c.id} className="item" style={{ alignItems: 'center' }}>
              <span style={{ width: 36, height: 36, borderRadius: 11, display: 'grid', placeItems: 'center', background: `${c.color}22`, fontSize: '1.1rem' }} aria-hidden>{c.icon}</span>
              <div className="grow">
                <div className="item-title">{c.name}</div>
                <div className="item-meta"><span className="dot" style={{ background: c.color }} /> {count(c.id)} pendientes</div>
              </div>
              <button className="icon-btn sm" aria-label={`Editar ${c.name}`} onClick={() => setEditing(c)}><Pencil /></button>
            </div>
          ))}
        </div>
        <button className="btn btn-soft btn-block" style={{ marginTop: 12 }} onClick={() => setEditing({ id: uid(), name: '', color: COLORS[cats.length % COLORS.length], icon: '🌿', position: cats.length })}>
          <Plus /> Nueva categoría
        </button>
      </section>
      {editing && (
        <CategoryEditor
          cat={editing}
          isNew={!snap.categories.some((c) => c.id === editing.id)}
          taken={snap.categories.filter((c) => c.id !== editing.id).map((c) => c.name.toLowerCase())}
          onClose={() => setEditing(null)}
          onSave={(c) => { saveCategory(c); setEditing(null); }}
          onDelete={() => { deleteCategory(editing.id); setEditing(null); }}
        />
      )}
    </>
  );
}

function CategoryEditor({ cat, isNew, taken, onClose, onSave, onDelete }: { cat: Category; isNew: boolean; taken: string[]; onClose: () => void; onSave: (c: Category) => void; onDelete: () => void }) {
  const [c, setC] = useState(cat);
  const dup = taken.includes(c.name.trim().toLowerCase());
  return (
    <Sheet
      title={isNew ? 'Nueva categoría' : 'Editar categoría'}
      onClose={onClose}
      footer={
        <>
          {!isNew && <button className="btn btn-danger" onClick={onDelete}><Trash2 /> Eliminar</button>}
          <button className="btn btn-primary grow" disabled={!c.name.trim() || dup} onClick={() => onSave({ ...c, name: c.name.trim() })}>Guardar</button>
        </>
      }
    >
      <div className="stack">
        <div className="field">
          <label className="label" htmlFor="ce-name">Nombre</label>
          <input id="ce-name" className="input" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} maxLength={40} autoFocus />
          {dup && <span className="tiny" style={{ color: 'var(--danger)' }}>Ya tienes una categoría con ese nombre.</span>}
        </div>
        <div className="field">
          <span className="label">Color</span>
          <div className="chips">
            {COLORS.map((col) => (
              <button key={col} className="chip" aria-pressed={c.color === col} onClick={() => setC({ ...c, color: col })} aria-label={`Color ${col}`} style={{ width: 38, padding: 0, justifyContent: 'center' }}>
                <span className="dot" style={{ background: col, width: 18, height: 18, boxShadow: c.color === col ? '0 0 0 2px #fff' : undefined }} />
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label">Ícono</span>
          <div className="chips">
            {EMOJIS.map((e) => (
              <button key={e} className="chip" aria-pressed={c.icon === e} onClick={() => setC({ ...c, icon: e })} style={{ fontSize: '1.1rem' }} aria-label={`Ícono ${e}`}>{e}</button>
            ))}
          </div>
        </div>
        {!isNew && <p className="tiny muted">Si la eliminas, sus actividades quedan sin categoría (no se borran).</p>}
      </div>
    </Sheet>
  );
}
