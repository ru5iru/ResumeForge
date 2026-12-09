import { academicTemplate } from './academicTemplate';
import { classicTemplate } from './classicTemplate';
import { modernTemplate } from './modernTemplate';
import { professionalTemplate } from './professionalTemplate';
import { createTemplateRegistry, type TemplateRegistry } from './templateRegistry';

export const BUILTIN_TEMPLATES = [
  classicTemplate,
  modernTemplate,
  professionalTemplate,
  academicTemplate,
] as const;

export const defaultTemplateRegistry: TemplateRegistry = createTemplateRegistry(BUILTIN_TEMPLATES);
