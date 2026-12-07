import React from "react";
import {
  Button as GButton,
  Select as GSelect,
  Checkbox as GCheckbox,
  TextArea as GTextArea,
} from "@gravity-ui/uikit";
import type { SelectProps } from "@gravity-ui/uikit";
export { Alert, ThemeProvider, Provider, Loader, Modal, Disclosure, Accordion, HelpMark, TabProvider, TabList, Tab, TabPanel } from "@gravity-ui/uikit";
export const Button = (props: React.ComponentProps<typeof GButton>) => (
  <GButton size="xl" {...props} />
);
type AppSelectProps = SelectProps<unknown, string> & {
  "aria-invalid"?: boolean;
};
export const Select = ({
  "aria-invalid": invalid,
  ...props
}: AppSelectProps) => (
  <GSelect
    size="xl"
    width="max"
    validationState={invalid ? "invalid" : undefined}
    {...props}
  />
);
export const TextArea = (props: React.ComponentProps<typeof GTextArea>) => (
  <GTextArea size="xl" {...props} />
);
export const Checkbox = (props: React.ComponentProps<typeof GCheckbox>) => (
  <GCheckbox size="l" className="document-checkbox" {...props} />
);
