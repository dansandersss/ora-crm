# Shared ORA modal

All dialog shells are implemented by `components/ui/Modal.tsx`, styled exclusively by `components/ui/Modal.css`. Feature components keep their fields, validation and submit callbacks; they do not create another dialog or overlay. The former ClientDialog wrapper was removed. Client create/edit, balance adjustments, account status, prepaid activation, content editor/archive, session create/manage and the client preview use this component.

Props: `titleId` (ID of the heading inside content), `ariaLabel` (for a headingless drawer), `busy`, `onClose`, `children`, `size` (`sm`, `md`, `lg`), `variant` (`center`, `drawer`), optional `icon`, and layout-only `className`. The centered variant supplies a gold icon badge; the drawer preserves the sidebar layout. Use feature styling only for content layout, never shell or form-control styling.

The shell owns the close button, native modal top layer and focus trap, initial input focus, Escape/outside-click handling, scroll locking with nesting support, focus restoration, responsive limits, entrance/reduced-motion behavior, centered titles, translucent glass, input styling, select arrows, and primary submit presentation. Busy state prevents dismissal. Glass uses inline backdropFilter/WebkitBackdropFilter to survive stylesheet processing. Browser verification confirmed 36px shell blur and 16px backdrop blur.

Reference fields that are not implemented in the backend (email verification/code) were not added as nonfunctional controls. Existing real forms remain functional.

Checks: TypeScript, targeted ESLint, a repository scan confirming only the shared component owns a dialog, and browser checks of client creation styling/focus/Escape and the session form. No client or session records were created during UI checks.
