import { createContext, useContext } from 'react';

const FormLockContext = createContext(false);

export const FormLock = FormLockContext;

export const useFormLocked = (): boolean => useContext(FormLockContext);
