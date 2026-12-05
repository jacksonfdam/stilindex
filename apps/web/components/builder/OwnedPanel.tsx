'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { OwnedItem } from '@stilindex/core';
import { ownedImageUrl } from '@/components/look/PieceTile';
import { ProductImage } from '@/components/product/ProductImage';
import { callApi } from '@/lib/api';
import { CATEGORY_LABEL } from '@/lib/labels';
import { AddToLookButton } from './AddToLookButton';
import { OwnedForm } from './OwnedForm';
import { useBuilder } from './useBuilder';

/**
 * Clothes the user already owns. An owned item takes its slot in a look at
 * no cost, so the budget goes to the pieces that are missing. This is the
 * app's only wardrobe feature, on purpose.
 */
export function OwnedPanel({ items }: { items: OwnedItem[] }) {
  const router = useRouter();
  const { state, dispatch } = useBuilder();
  const [failure, setFailure] = useState('');

  const remove = async (item: OwnedItem) => {
    setFailure('');
    const result = await callApi('DELETE', `/api/owned/${encodeURIComponent(item.id)}`);
    if (!result.ok) return setFailure(result.message);
    if (state.slots[item.category]?.id === item.id) dispatch({ type: 'remove', category: item.category });
    router.refresh();
  };

  return (
    <details className="rounded-md border p-3">
      <summary className="cursor-pointer text-sm font-semibold">
        Clothes you own <span className="price font-normal text-muted-foreground">{items.length}</span>
      </summary>
      <div className="mt-3 flex flex-col gap-4">
        <p className="text-xs text-muted-foreground">
          Add something you already have and build the look around it. Photos of your clothes stay in this folder on your machine.
        </p>
        {items.length > 0 && (
          <ul role="list" className="relative flex gap-3 overflow-x-auto overscroll-x-contain pb-1">
            {items.map((item) => (
              <li key={item.id} className="flex w-36 shrink-0 flex-col gap-1.5">
                <ProductImage imageUrl={ownedImageUrl(item.id)} alt="" />
                <span className="text-[0.6875rem] uppercase tracking-wider text-muted-foreground">{CATEGORY_LABEL[item.category]}</span>
                <span className="line-clamp-2 text-sm leading-snug">{item.title}</span>
                <span className="price text-xs text-muted-foreground">owned · 0 kr</span>
                <AddToLookButton category={item.category} piece={{ id: item.id, priceSEK: 0, label: item.title, storeName: null, sample: false }} />
                <button
                  type="button"
                  onClick={() => remove(item)}
                  className="min-h-11 rounded-md border border-input px-3 text-sm hover:bg-secondary"
                >
                  Remove<span className="sr-only">: {item.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            <span aria-hidden="true">⚠ </span>
            <span className="sr-only">Error: </span>
            {failure}
          </p>
        )}
        <OwnedForm />
      </div>
    </details>
  );
}
