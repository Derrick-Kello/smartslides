"use client";

export function MarkdownRenderer({ content }: { content: string }) {
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
  let listItems: string[] = [];
  let isOrdered = false;

  const flushList = (key: string) => {
    if (listItems.length > 0) {
      const Tag = isOrdered ? "ol" : "ul";
      elements.push(
        <Tag key={key}>
          {listItems.map((item, i) => (
            <li key={i} dangerouslySetInnerHTML={{ __html: formatInline(item) }} />
          ))}
        </Tag>
      );
      listItems = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith("## ")) {
      flushList(`l-h2-${i}`);
      elements.push(
        <h2 key={i} dangerouslySetInnerHTML={{ __html: formatInline(line.slice(3)) }} />
      );
    } else if (line.startsWith("### ")) {
      flushList(`l-h3-${i}`);
      elements.push(
        <h3 key={i} dangerouslySetInnerHTML={{ __html: formatInline(line.slice(4)) }} />
      );
    } else if (line.startsWith("# ")) {
      flushList(`l-h1-${i}`);
      elements.push(
        <h1 key={i} dangerouslySetInnerHTML={{ __html: formatInline(line.slice(2)) }} />
      );
    } else if (line.match(/^[-*] /)) {
      isOrdered = false;
      listItems.push(line.slice(2));
    } else if (line.match(/^\d+\.\s/)) {
      isOrdered = true;
      listItems.push(line.replace(/^\d+\.\s/, ""));
    } else {
      flushList(`l-p-${i}`);
      if (line.trim()) {
        elements.push(
          <p key={i} dangerouslySetInnerHTML={{ __html: formatInline(line) }} />
        );
      }
    }
  }
  flushList("end");
  return <div className="prose">{elements}</div>;
}

function formatInline(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`(.+?)`/g, "<code>$1</code>")
    .replace(/🔴/g, '<span style="color:var(--destructive)">🔴</span>')
    .replace(/🟡/g, '<span style="color:#eab308">🟡</span>')
    .replace(/🟢/g, '<span style="color:#22c55e">🟢</span>');
}
