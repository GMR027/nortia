import { useTranslation } from 'react-i18next'
import {
  FolderTree,
  Map,
  Megaphone,
  Scale,
  Sparkles,
} from 'lucide-react'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../../components/ui/tabs'
import { CategoriesTab } from './CategoriesTab'
import { LegalTab } from './LegalTab'
import { NoticesTab } from './NoticesTab'
import { RegionsTab } from './RegionsTab'
import { VersionsTab } from './VersionsTab'

export function ContentPage() {
  const { t } = useTranslation('admin')

  return (
    <div className="mx-auto w-full max-w-7xl">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
          {t('eyebrow')}
        </p>
        <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
          {t('content.title')}
        </h1>
        <p className="mt-2 text-base text-map-muted">
          {t('content.subtitle')}
        </p>
      </header>

      <Tabs defaultValue="legal" className="mt-6">
        <TabsList>
          <TabsTrigger value="legal">
            <Scale aria-hidden="true" size={16} />
            {t('content.tabs.legal')}
          </TabsTrigger>
          <TabsTrigger value="notices">
            <Megaphone aria-hidden="true" size={16} />
            {t('content.tabs.notices')}
          </TabsTrigger>
          <TabsTrigger value="versions">
            <Sparkles aria-hidden="true" size={16} />
            {t('content.tabs.versions')}
          </TabsTrigger>
          <TabsTrigger value="regions">
            <Map aria-hidden="true" size={16} />
            {t('content.tabs.regions')}
          </TabsTrigger>
          <TabsTrigger value="categories">
            <FolderTree aria-hidden="true" size={16} />
            {t('content.tabs.categories')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="legal">
          <LegalTab />
        </TabsContent>
        <TabsContent value="notices">
          <NoticesTab />
        </TabsContent>
        <TabsContent value="versions">
          <VersionsTab />
        </TabsContent>
        <TabsContent value="regions">
          <RegionsTab />
        </TabsContent>
        <TabsContent value="categories">
          <CategoriesTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
