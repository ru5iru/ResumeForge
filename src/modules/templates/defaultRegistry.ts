import { academicTemplate } from './academicTemplate';
import { classicTemplate } from './classicTemplate';
import { compactTemplate } from './compactTemplate';
import { entryTemplate } from './entryTemplate';
import { modernTemplate } from './modernTemplate';
import { photoHeaderTemplate } from './photoHeaderTemplate';
import { creativeTemplate } from './creativeTemplate';
import { executiveTemplate } from './executiveTemplate';
import { europassStyleTemplate } from './europassStyleTemplate';
import { photoSidebarTemplate } from './photoSidebarTemplate';
import { professionalTemplate } from './professionalTemplate';
import { technicalTemplate } from './technicalTemplate';
import { createTemplateRegistry, type TemplateRegistry } from './templateRegistry';

export const BUILTIN_TEMPLATES = [
  classicTemplate,
  modernTemplate,
  professionalTemplate,
  academicTemplate,
  compactTemplate,
  technicalTemplate,
  entryTemplate,
  photoHeaderTemplate,
  photoSidebarTemplate,
  europassStyleTemplate,
  executiveTemplate,
  creativeTemplate,
] as const;

export const defaultTemplateRegistry: TemplateRegistry = createTemplateRegistry(BUILTIN_TEMPLATES);
