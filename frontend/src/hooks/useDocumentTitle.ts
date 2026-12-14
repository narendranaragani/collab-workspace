import { useEffect } from 'react';

/** Sets "<page> | Collab" as the tab title. */
export const useDocumentTitle = (title: string) => {
  useEffect(() => {
    document.title = title ? `${title} | Collab` : 'Collab';
  }, [title]);
};
