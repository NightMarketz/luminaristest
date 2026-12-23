'use client';

import React from 'react';
import { useTranslation } from 'next-i18next';
import { MdKeyboardArrowRight } from 'react-icons/md';
import type { VariantGroup } from '../utils/variantGroups';

interface VariantGroupRowProps {
  group: VariantGroup;
  colSpan: number;
  isOpen: boolean;
  onToggle: () => void;
}

/** Cabeçalho do grupo na lista: nome do produto de origem e quantas variações ele tem (CP-25). */
export function VariantGroupRow({ group, colSpan, isOpen, onToggle }: VariantGroupRowProps) {
  const { t } = useTranslation('common');
  return (
    <tr className="bg-blue-50/60 dark:bg-blue-950/20 border-t-2 border-gray-200 dark:border-gray-800">
      <th scope="colgroup" colSpan={colSpan} className="px-2 py-2 text-left">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <MdKeyboardArrowRight size={20} className={`text-gray-400 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`} />
          <span className="text-sm font-black text-gray-900 dark:text-white">{group.name}</span>
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">{t('products_view.variants.group_count', { count: group.count })}</span>
        </button>
      </th>
    </tr>
  );
}
