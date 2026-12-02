import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { UserService } from '../../../lib/services/user.service';
import type { IUser } from '../../../types/User';

export interface UserListPagination {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

export interface UserListState {
  users: IUser[];
  loading: boolean;
  /** Falha da última carga; a tela traduz a causa. */
  loadError: { cause: unknown } | null;
  pagination: UserListPagination | null;
  currentPage: number;
  setCurrentPage: Dispatch<SetStateAction<number>>;
  reload: (pageToFetch: number) => Promise<void>;
  /** Exclui e recarrega a página que sobra; a falha sobe para a tela decidir o aviso. */
  remove: (userId: string) => Promise<void>;
}

/** Lista paginada de usuários (`pages/users`). Só a resposta do último pedido de carga vale. */
export function useUserList(limit: number): UserListState {
  const [users, setUsers] = useState<IUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ cause: unknown } | null>(null);
  const [pagination, setPagination] = useState<UserListPagination | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const reqRef = useRef(0);

  const reload = useCallback(async (pageToFetch: number) => {
    const req = ++reqRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await UserService.getUsers(pageToFetch, limit);
      if (req !== reqRef.current) return;
      setUsers(data.data);
      setPagination(data.pagination as UserListPagination);
      setCurrentPage(data.pagination?.page || 1);
    } catch (err) {
      if (req !== reqRef.current) return;
      setLoadError({ cause: err });
      setUsers([]);
      setPagination(null);
    } finally {
      if (req === reqRef.current) setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    void reload(currentPage);
  }, [reload, currentPage]);

  const remove = useCallback(async (userId: string) => {
    setLoading(true);
    try {
      await UserService.deleteUser(userId);
      // Era a última linha da última página: volta uma página.
      const newCurrentPage = (pagination?.totalPages === currentPage && users.length === 1 && currentPage > 1)
        ? currentPage - 1
        : currentPage;
      void reload(newCurrentPage);
    } finally {
      setLoading(false);
    }
  }, [pagination, currentPage, users.length, reload]);

  return { users, loading, loadError, pagination, currentPage, setCurrentPage, reload, remove };
}
