import { useMemo, useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import { FIRESTORE_COLLECTIONS } from '../data/architectureData';

export function SchemaExplorerView() {
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>(
    FIRESTORE_COLLECTIONS[0].id
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedJson, setCopiedJson] = useState<boolean>(false);

  const selectedCollection = useMemo(
    () =>
      FIRESTORE_COLLECTIONS.find((c) => c.id === selectedCollectionId) ??
      FIRESTORE_COLLECTIONS[0],
    [selectedCollectionId]
  );

  const filteredFields = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return selectedCollection.fields;
    return selectedCollection.fields.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.type.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q)
    );
  }, [selectedCollection, searchQuery]);

  const jsonString = useMemo(
    () => JSON.stringify(selectedCollection.sampleJson, null, 2),
    [selectedCollection]
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500">
            Step 1 · Cloud Firestore Data Model
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
            Collections, Documents & Field Constraints
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Seven normalized Firestore collections designed to isolate biometric embeddings,
            enforce one vote per user per election, and keep ballot selections unlinkable to voter
            identities.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter fields in collection..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3">
        {FIRESTORE_COLLECTIONS.map((col) => {
          const active = col.id === selectedCollection.id;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => setSelectedCollectionId(col.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {col.displayName}
            </button>
          );
        })}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="font-mono text-sm font-semibold text-blue-700">
                {selectedCollection.path}
              </p>
              <p className="mt-1 text-sm text-slate-600">{selectedCollection.purpose}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span>Access: {selectedCollection.accessSummary}</span>
            <span aria-hidden="true">·</span>
            <span>
              Composite Indexes: {selectedCollection.indexes.join(' / ')}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-6 py-3">Field</th>
                <th className="px-4 py-3">Firestore Type</th>
                <th className="px-4 py-3">Constraint</th>
                <th className="px-6 py-3">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredFields.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-sm text-slate-500">
                    No fields match &ldquo;{searchQuery}&rdquo; in {selectedCollection.displayName}.
                  </td>
                </tr>
              ) : (
                filteredFields.map((field) => (
                  <tr key={field.name} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                      {field.name}
                      {field.required ? (
                        <span className="ml-1.5 text-blue-700" title="Required">
                          *
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {field.type}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {field.constraint}
                    </td>
                    <td className="px-6 py-3 text-xs leading-relaxed text-slate-600">
                      {field.description}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-950 text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <p className="font-mono text-xs text-slate-300">
            Sample Document · {selectedCollection.path}
          </p>
          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {copiedJson ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Copied JSON</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy JSON</span>
              </>
            )}
          </button>
        </div>
        <pre className="overflow-x-auto p-5 font-mono text-xs leading-relaxed text-slate-200">
          {jsonString}
        </pre>
      </div>
    </div>
  );
}
