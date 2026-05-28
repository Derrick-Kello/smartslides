"use client";

import { useMemo, useState } from "react";
import { Table2, ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Props {
  slideText: string;
  pageCount: number;
}

interface PageRow {
  page: number;
  preview: string;
  wordCount: number;
  hasDefinitions: boolean;
  hasLists: boolean;
  keyTerms: string[];
}

type SortKey = "page" | "wordCount";

export function DataTableView({ slideText, pageCount }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("page");
  const [sortAsc, setSortAsc] = useState(true);

  const rows: PageRow[] = useMemo(() => {
    let splits = slideText.split(/\f|\n{4,}|(?=\n\s*(?:Slide|Page)\s*\d)/i);
    if (splits.length < 2) {
      const chunkSize = Math.ceil(slideText.length / Math.max(pageCount, 1));
      splits = [];
      for (let i = 0; i < slideText.length; i += chunkSize) {
        splits.push(slideText.slice(i, i + chunkSize));
      }
    }

    return splits
      .map((text, i) => text.trim())
      .filter((t) => t.length > 0)
      .map((text, i) => {
        const words = text.split(/\s+/).filter(Boolean);
        const hasDefinitions = /(?:is defined as|refers to|means|definition)/i.test(text);
        const hasLists = /(?:^[-•*]\s|^\d+[\.)]\s)/m.test(text);

        // Extract capitalized multi-word terms as potential key terms
        const termMatches = text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b/g) || [];
        const uniqueTerms = [...new Set(termMatches)].slice(0, 3);

        return {
          page: i + 1,
          preview: text.slice(0, 80).replace(/\n/g, " "),
          wordCount: words.length,
          hasDefinitions,
          hasLists,
          keyTerms: uniqueTerms,
        };
      });
  }, [slideText, pageCount]);

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      const mul = sortAsc ? 1 : -1;
      return (a[sortKey] - b[sortKey]) * mul;
    });
  }, [rows, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(true); }
  };

  const totalWords = rows.reduce((s, r) => s + r.wordCount, 0);
  const avgWords = Math.round(totalWords / Math.max(rows.length, 1));
  const defPages = rows.filter((r) => r.hasDefinitions).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Table2 className="w-5 h-5 text-primary" />
        <h2 className="text-lg font-semibold">Data Table</h2>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Total Slides", value: rows.length },
          { label: "Total Words", value: totalWords.toLocaleString() },
          { label: "Avg Words/Slide", value: avgWords },
          { label: "Slides w/ Definitions", value: defPages },
        ].map(({ label, value }) => (
          <Card key={label}>
            <CardContent className="pt-4 pb-3 text-center">
              <p className="text-2xl font-bold">{value}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Table */}
      <Card>
        <ScrollArea className="h-[calc(100vh-380px)]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card border-b">
              <tr>
                <th className="text-left p-3 font-medium">
                  <Button variant="ghost" size="sm" className="h-auto p-0 font-medium" onClick={() => toggleSort("page")}>
                    Page <ArrowUpDown className="w-3 h-3 ml-1 inline" />
                  </Button>
                </th>
                <th className="text-left p-3 font-medium">Content Preview</th>
                <th className="text-left p-3 font-medium">
                  <Button variant="ghost" size="sm" className="h-auto p-0 font-medium" onClick={() => toggleSort("wordCount")}>
                    Words <ArrowUpDown className="w-3 h-3 ml-1 inline" />
                  </Button>
                </th>
                <th className="text-left p-3 font-medium">Features</th>
                <th className="text-left p-3 font-medium">Key Terms</th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row) => (
                <tr key={row.page} className="border-b hover:bg-accent/30 transition-colors">
                  <td className="p-3 font-mono text-xs">{row.page}</td>
                  <td className="p-3 text-muted-foreground max-w-[200px] truncate">{row.preview}</td>
                  <td className="p-3">{row.wordCount}</td>
                  <td className="p-3">
                    <div className="flex gap-1">
                      {row.hasDefinitions && <Badge variant="secondary" className="text-[10px]">Defs</Badge>}
                      {row.hasLists && <Badge variant="outline" className="text-[10px]">Lists</Badge>}
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex gap-1 flex-wrap">
                      {row.keyTerms.map((t) => (
                        <Badge key={t} variant="outline" className="text-[10px]">{t}</Badge>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      </Card>
    </div>
  );
}
