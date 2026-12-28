// Python in the editor of code
import {python} from "@codemirror/lang-python";
import {indentUnit} from "@codemirror/language";

export const python_extensions = [python(), indentUnit.of("    ")];
