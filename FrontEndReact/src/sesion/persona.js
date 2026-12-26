import { createContext, useContext } from 'react';

// Nombre y correo de quien ingresó, como quedaron en la base de datos
export const Persona = createContext(null);
export const usePersona = () => useContext(Persona);
