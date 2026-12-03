import {FORMULA} from "./formula.js";
export const CATEGORIES=Object.freeze({formula:FORMULA});
export function getCategory(id){if(!Object.hasOwn(CATEGORIES,id))throw new RangeError("Categoria indisponível");return CATEGORIES[id];}
export const CATEGORY=getCategory("formula");
