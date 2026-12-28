// Every shader made so far, all in one go: nobody rides here, so there is nothing to build meanwhile.
import { Compiler } from '../js/view.js';
export const compileAll = async () => { const shaders = new Compiler(); await shaders.first(); await shaders.rest(); };
