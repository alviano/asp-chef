import {render, screen} from '@testing-library/svelte';
import InputPanel from './InputPanel.svelte';
import {consts} from "$lib/consts";

describe('<InputPanel />', () => {
  it('should render the given value and count its models', () => {
    const value = `hello.\n${consts.SYMBOLS.MODELS_SEPARATOR}\nworld.`;
    render(InputPanel, {value: value});
    expect(screen.getByText('Input')).toBeInTheDocument();
    expect(screen.getByText('models: 2')).toBeInTheDocument();
    const mirror = screen.getByTestId('InputPanel-textarea').querySelector('.d-test');
    expect(mirror?.textContent).toBe(value);
  })
});
