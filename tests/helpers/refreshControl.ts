import { isValidElement, type ReactNode } from 'react';
import type { ListRefreshControlProps } from '../../src/components/ListRefreshControl.types';

/** 列表的下拉刷新参数，取自传给 `refreshControl` 的组件。 */
export function getRefreshProps(control: ReactNode): ListRefreshControlProps {
  if (!isValidElement<ListRefreshControlProps>(control)) {
    throw new Error('列表没有接下拉刷新');
  }
  return control.props;
}
