'use client';

import React, { useId } from 'react';

interface FilterGroupProps {
    label?: string;
    icon?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
    labelClassName?: string;
}

type FieldElement = React.ReactElement<{ id?: string }>;

const isField = (node: React.ReactNode): node is FieldElement =>
    React.isValidElement(node) && (node.type === 'input' || node.type === 'select' || node.type === 'textarea');

/**
 * FilterGroup - Replicates the label + control styling from the sidebars.
 * The visible label is also the accessible name: of the field when it is the only child, of the group otherwise (row of buttons).
 */
export function FilterGroup({
    label,
    icon,
    children,
    className = '',
    labelClassName = ''
}: FilterGroupProps) {
    const baseId = useId();
    const field = isField(children) ? children : null;
    const fieldId = field ? field.props.id ?? `${baseId}-field` : undefined;
    const labelId = `${baseId}-label`;
    const isNamedGroup = Boolean(label) && !field;

    return (
        <div
            role={isNamedGroup ? 'group' : undefined}
            aria-labelledby={isNamedGroup ? labelId : undefined}
            className={`flex flex-col gap-1.5 min-w-[140px] flex-shrink-0 ${className}`}
        >
            {label && (
                <label id={labelId} htmlFor={fieldId} className={`block text-[10px] font-black text-gray-400 dark:text-neutral-500 uppercase tracking-widest pl-1 flex items-center gap-1.5 ${labelClassName}`}>
                    {icon}
                    {label}
                </label>
            )}
            <div className="flex items-center gap-2">
                {field ? React.cloneElement(field, { id: fieldId }) : children}
            </div>
        </div>
    );
}

export default FilterGroup;
