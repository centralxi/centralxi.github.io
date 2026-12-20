import { SOURCES, STATUS_LABEL, type Field, type SourceId } from '../data/provenance';

export function sourceText(source: string): string {
  return source in SOURCES ? SOURCES[source as SourceId].title : source;
}

export function FieldValue<T>({ field, unit = '', format }: { field: Field<T>; unit?: string; format?: (v: T) => string }) {
  const text = field.value === null ? '—' : `${format ? format(field.value) : String(field.value)}${unit}`;
  return (
    <span className="field" title={sourceText(field.source)}>
      {text} <span className={`badge ${field.status}`}>{STATUS_LABEL[field.status]}</span>
    </span>
  );
}
