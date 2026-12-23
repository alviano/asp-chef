<script lang="ts">
    let {size = undefined, color = undefined, class: className = '', ...rest}:
        {size?: string, color?: string, class?: string, [key: string]: unknown} = $props();

    // full class names, so that Tailwind finds them
    const COLORS = {
        primary: 'text-primary', secondary: 'text-secondary', success: 'text-success', danger: 'text-error',
        warning: 'text-warning', info: 'text-info', light: 'text-light', dark: 'text-dark',
    };
</script>

<span role="status" class={['spinner-border', size === 'sm' && 'spinner-border-sm', COLORS[color] ?? '', className]}
      {...rest}></span>
