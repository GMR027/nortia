import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useTranslation } from 'react-i18next'
import { Eye, Pencil } from 'lucide-react'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../../components/ui/tabs'
import { Textarea } from '../../components/ui/textarea'

export function MarkdownPreview({ value }: { value: string }) {
  if (!value.trim()) {
    return <p className="text-sm text-map-muted">—</p>
  }

  return (
    <div className="grid gap-3 text-sm leading-relaxed text-map-text [&_a]:text-mercedes-accent [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-map-border [&_blockquote]:pl-3 [&_blockquote]:text-map-muted [&_code]:rounded [&_code]:bg-map-primary [&_code]:px-1 [&_h1]:text-title [&_h1]:font-semibold [&_h2]:text-body-lg [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ol_li]:list-decimal [&_p]:leading-relaxed [&_strong]:font-semibold [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-map-border [&_td]:p-2 [&_th]:border [&_th]:border-map-border [&_th]:bg-map-primary [&_th]:p-2 [&_th]:text-left">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>
    </div>
  )
}

export function MarkdownEditor({
  id,
  label,
  value,
  onChange,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation('admin')

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <Tabs defaultValue="write">
        <TabsList className="w-fit">
          <TabsTrigger value="write">
            <Pencil aria-hidden="true" size={15} />
            {t('markdown.write')}
          </TabsTrigger>
          <TabsTrigger value="preview">
            <Eye aria-hidden="true" size={15} />
            {t('markdown.preview')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="write">
          <Textarea
            id={id}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="min-h-72 font-mono text-sm"
          />
        </TabsContent>
        <TabsContent value="preview">
          <div className="min-h-72 rounded-lg border border-map-border bg-map-primary p-4">
            <MarkdownPreview value={value} />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
