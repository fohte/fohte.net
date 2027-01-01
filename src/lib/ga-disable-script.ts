const disabledExactHosts = ['localhost', '127.0.0.1']
const disabledHostSuffixes = ['.pages.dev']

export const createGaDisableScript = (measurementId: string): string => `
<script>
  if (
    ${JSON.stringify(disabledExactHosts)}.includes(location.hostname) ||
    ${JSON.stringify(disabledHostSuffixes)}.some((suffix) => location.hostname.endsWith(suffix))
  ) {
    window[${JSON.stringify(`ga-disable-${measurementId}`)}] = true;
  }
</script>`
