import './ui/styles.css';
import { start } from './ui/app';

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
