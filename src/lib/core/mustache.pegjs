// The Mustache queries of ASP Chef ({{ ... }}). Compiled at build time by the pegjs plugin (pegjs.vite.js).

Start
  = content:Content* { return { type: "Program", body: content } }

Content
  = MustacheReset
  / MustachePersistent
  / FString
  / MultilineString
  / MustacheExpression
  / MustacheQuery
  / LiteralContent
  
MustacheReset
  = "{{-}}" { return { type: "Reset" } }

MustachePersistent
  = "{{" mode:[*+] asp:AspContent "}}" { 
      return { type: "Persistent", mode: mode, code: asp } 
  }

MustacheExpression
  = "{{=" left:MustacheTerms ":"? right:AspContent? "}}" { 
      return { type: "Expression", terms: left, code: right } 
  }

MustacheQuery
  = "{{" asp:AspContent "}}" { 
      return { type: "Query", code: asp } 
  }

MustacheTerms
  = parts:(FString / MultilineString / MustacheExpression / QuotedString / TermText)* { return parts }

AspContent
  = parts:(FString / MultilineString / MustacheExpression / AspText)* { return parts }

QuotedString
  = val:$('"' ('\\' . / !'"' .)* '"') { return { type: "Text", value: val } }
  / val:$("'" ('\\' . / !"'" .)* "'") { return { type: "Text", value: val } }

TermText
  = val:$( (!":" !"}}" !"{{" !'"' !"'" .)+ ) { return { type: "Text", value: val } }

AspText
  = val:$( (!"}}" !"{{" .)+ ) { return { type: "Text", value: val } }

FString
  = '{{f"' parts:FStringBody '"}}'  { return { type: "FString", parts: parts } }

FStringBody
  = parts:(FStringInterpolation / FStringLiteral / FString)* { return parts }

FStringInterpolation
  = "${" v:VarName fmt:FormatSpecifier? "}" {
      return { type: "Variable", name: v, format: fmt || "%s" }
  }

FStringLiteral
  = val:$( (!"${" !'"}}' !'{{f"' .)+ ) { return { type: "Literal", value: val } }

VarName 
  = name:$([^:}]+) { return name.trim() }

FormatSpecifier 
  = ":" fmt:$([%a-zA-Z0-9.]+) { return fmt }

MultilineString
  = '{{"' val:$( (!'"}}'  .)* ) '"}}'  { return { type: "MultilineString", value: val } }

LiteralContent
  = val:$( (!"{{" .)+ ) { return { type: "Text", value: val } }
