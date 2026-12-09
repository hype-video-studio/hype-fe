'use client';

import { Trash2 } from 'lucide-react';
import { useId, useRef, useState, useTransition } from 'react';
import { deleteFlow } from '@/features/flow/delete-flow';

type DeleteHypeButtonProps = {
  id: string;
  title: string;
  generating: boolean;
};

export function DeleteHypeButton({ id, title, generating }: DeleteHypeButtonProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const labelId = useId();
  const detailsId = useId();
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  function confirmDelete() {
    setError('');
    startTransition(async () => {
      try {
        const error = await deleteFlow(id);
        if (error) setError(error);
        else dialog.current?.close();
      } catch {
        setError('작업을 삭제하지 못했어요. 다시 시도해 주세요.');
      }
    });
  }

  return (
    <>
      <button
        type="button"
        aria-label={`${title} 삭제`}
        aria-haspopup="dialog"
        className="absolute top-2 right-2 z-10 inline-grid size-10 cursor-pointer place-items-center rounded-lg bg-black/70 text-white shadow-sm hover:bg-black/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3182f6]"
        onClick={() => {
          setError('');
          dialog.current?.showModal();
        }}
      >
        <Trash2 size={17} aria-hidden />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={labelId}
        aria-describedby={detailsId}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-white/15 bg-[#202027] p-5 text-slate-100 shadow-2xl backdrop:bg-black/65"
      >
        <h2 id={labelId} className="text-base font-semibold">작업을 삭제할까요?</h2>
        <div id={detailsId} className="mt-2 space-y-2 text-sm leading-relaxed break-keep text-slate-300">
          <p className="font-medium text-slate-100">{title}</p>
          <p>삭제하면 최근 작업 목록과 편집기에서 이 작업이 사라집니다.</p>
          {generating && <p>이미 접수된 생성은 외부 서비스에서 계속될 수 있어요.</p>}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
        <div className="mt-5 flex justify-end gap-2 text-sm font-semibold">
          <button type="button" disabled={pending} onClick={() => dialog.current?.close()}
            className="min-h-10 cursor-pointer rounded-lg bg-white/10 px-4 text-slate-100 hover:bg-white/15 disabled:opacity-50">
            취소
          </button>
          <button type="button" disabled={pending} onClick={confirmDelete}
            className="min-h-10 cursor-pointer rounded-lg bg-red-600 px-4 text-white hover:bg-red-500 disabled:opacity-50">
            {pending ? '삭제 중…' : '삭제'}
          </button>
        </div>
      </dialog>
    </>
  );
}
