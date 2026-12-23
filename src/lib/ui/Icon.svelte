<script lang="ts">
    // An icon of Bootstrap Icons (its font is loaded by app.html)
    let {name, class: className = '', ...rest}: {name: string, class?: string, [key: string]: unknown} = $props();
</script>

<i class={[`bi bi-${name}`, className]} {...rest}></i>
