import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Toast, ToastType } from '../../components/ui/feedback/Toast';
import { useIsClient } from '../hooks/useIsClient';

interface ToastMessage {
    id: string;
    type: ToastType;
    message: string;
    title?: string;
}

interface ToastContextType {
    showToast: (message: string, type?: ToastType, title?: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastMessage[]>([]);
    // SSR guard — createPortal precisa de document.body (não existe no servidor)
    const mounted = useIsClient();

    // Dedupe: um toast igual (tipo + título + texto) já visível não ganha cópia — N requisições paralelas que falham
    // pelo mesmo motivo (ex.: os 12 GETs da grade do Simples) mostram um aviso só. Decisão do dono, 2026-10-15
    // (D-2026-10-15-FE-SIMPLES-PR-A-LACUNAS, lacuna 3).
    const showToast = useCallback((message: string, type: ToastType = 'info', title?: string) => {
        const id = Math.random().toString(36).substring(2, 9);
        setToasts((prev) =>
            prev.some((t) => t.type === type && t.message === message && t.title === title)
                ? prev
                : [...prev, { id, type, message, title }]
        );
    }, []);

    const removeToast = useCallback((id: string) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    // Escuta eventos globais de notificação (disparados por apiClient, services, etc.)
    useEffect(() => {
        const handler = (e: Event) => {
            const { message, type, title } = (e as CustomEvent).detail;
            showToast(message, type ?? 'info', title);
        };
        window.addEventListener('app:notify', handler);
        return () => {
            window.removeEventListener('app:notify', handler);
        };
    }, [showToast]);

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            {/* Portal garante que o toast escapa de qualquer stacking context pai
                (transform, filter, will-change) — mesmo padrão do ConfirmModal */}
            {mounted && createPortal(
                <div
                    id="global-toast-container"
                    // Fechar o aviso não é clique fora da janela aberta (Modal ignora este atributo).
                    data-modal-portal="true"
                    // Embaixo o aviso cobre botões, e o de erro fica até ser fechado: sobe em tela estreita (abaixo da barra
                    // de 64px) e, em qualquer largura, enquanto há janela aberta.
                    className="fixed top-20 sm:top-auto sm:bottom-6 right-6 z-[9999] flex flex-col gap-3 pointer-events-none items-end [body:has([aria-modal=true])_&]:bottom-auto [body:has([aria-modal=true])_&]:top-6"
                    style={{ width: 'min(420px, calc(100vw - 48px))' }}
                >
                    {toasts.map((toast) => (
                        <Toast
                            key={toast.id}
                            id={toast.id}
                            type={toast.type}
                            message={toast.message}
                            title={toast.title}
                            onClose={() => removeToast(toast.id)}
                        />
                    ))}
                </div>,
                document.body
            )}
        </ToastContext.Provider>
    );
}

export function useToast() {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error('useToast must be used within a ToastProvider');
    }
    return context;
}
