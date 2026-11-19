import {getRequestConfig} from 'next-intl/server';
import {notFound} from 'next/navigation';

const locales = ['es-ES', 'en-US', 'fr-FR'];

export default getRequestConfig(async ({locale}) => {
  if (!locales.includes(locale)) {
    return { locale: 'es-ES', messages: (await import(`./messages/es-ES.json`)).default };
  }
  return {
    locale,
    messages: (await import(`./messages/${locale}.json`)).default
  };
});
