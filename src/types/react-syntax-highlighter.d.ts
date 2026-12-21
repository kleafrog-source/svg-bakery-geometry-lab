// Minimal ambient declarations for react-syntax-highlighter (installed dep
// that ships without its own type declarations).
declare module 'react-syntax-highlighter' {
  import type { ComponentType, CSSProperties } from 'react';

  export interface SyntaxHighlighterProps {
    language?: string;
    style?: Record<string, Record<string, string>>;
    customStyle?: CSSProperties;
    codeTagProps?: Record<string, string>;
    className?: string;
    wrapLongLines?: boolean;
    children?: string;
    [key: string]: unknown;
  }

  export const Prism: ComponentType<SyntaxHighlighterProps>;
  export const Light: ComponentType<SyntaxHighlighterProps>;
  export const SyntaxHighlighter: ComponentType<SyntaxHighlighterProps>;
}

declare module 'react-syntax-highlighter/dist/esm/styles/prism' {
  export const oneDark: Record<string, Record<string, string>>;
  export const vscDarkPlus: Record<string, Record<string, string>>;
  export const atomDark: Record<string, Record<string, string>>;
}
