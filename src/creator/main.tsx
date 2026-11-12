import React from 'react';
import { createRoot } from 'react-dom/client';
import CreatorYard from './CreatorYard';
import './yard.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <CreatorYard />
  </React.StrictMode>,
);
