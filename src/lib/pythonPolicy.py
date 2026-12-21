"""Restricted statistical Python execution policy; not a general sandbox."""
import ast
import builtins
import json
import math

_ALLOWED_MODULES = {"pandas", "numpy", "scipy", "scipy.stats", "math"}
_ALLOWED_ATTRS = set("""
DataFrame Series Index Timestamp Timedelta to_numeric to_datetime concat merge cut qcut
array asarray arange linspace nan inf isnan isfinite where select clip percentile quantile
nanpercentile nanquantile nanmean nanmedian nanstd nanmin nanmax nansum nanvar
mean median std var min max sum abs sqrt log log10 exp power round floor ceil corrcoef
cov dot polyfit polyval diff cumsum cumprod unique stddev stats linregress zscore spearmanr
pearsonr ttest_ind ttest_rel norm cdf ppf describe corr cov count size shape columns index
dtypes dtype empty ndim values loc iloc at iat dt str cat year month day dayofweek
strftime to_period to_timestamp normalize date days total_seconds
groupby pivot_table pivot melt stack unstack value_counts nunique sort_values sort_index
reset_index set_index rename rename_axis reindex drop dropna fillna isna notna isnull notnull
drop_duplicates duplicated replace astype copy head tail nlargest nsmallest
min max sum mean median count std var quantile first last all any prod
agg aggregate transform rank rolling expanding ewm shift pct_change diff cumsum cumprod
cummin cummax clip between isin eq ne lt le gt ge round abs add sub mul div truediv
multiply divide subtract add_prefix add_suffix assign select_dtypes squeeze
lower upper strip contains startswith endswith len split get extract match
tolist tolist to_list to_numpy to_dict item squeeze transpose T flatten reshape
ravel repeat argsort argmax argmin sort take nonzero concatenate vstack hstack
slope intercept rvalue pvalue stderr intercept_stderr
""".split())
# These methods dispatch string arguments to other attributes. Limit their
# dynamic behavior to explicitly supported aggregation names.
_AGGS = set("sum mean median min max count size std var nunique first last prod any all quantile".split())
_DISPATCH = {"agg","aggregate","transform","pivot_table"}
_ALLOWED_BUILTINS = {name:getattr(builtins,name) for name in (
    "abs","all","any","bool","dict","enumerate","float","int","isinstance","len",
    "list","max","min","range","round","set","sorted","str","sum","tuple","zip"
)}
_ALLOWED_NODES = (
    ast.Module, ast.Import, ast.ImportFrom, ast.alias, ast.Assign, ast.AnnAssign,
    ast.AugAssign, ast.Expr, ast.Name, ast.Load, ast.Store, ast.Constant,
    ast.Attribute, ast.Subscript, ast.Slice, ast.Call, ast.keyword,
    ast.List, ast.Tuple, ast.Dict, ast.Set, ast.BinOp, ast.UnaryOp, ast.BoolOp,
    ast.Compare, ast.IfExp, ast.If, ast.For, ast.Break, ast.Continue, ast.Pass,
    ast.ListComp, ast.DictComp, ast.SetComp, ast.GeneratorExp, ast.comprehension,
    ast.operator, ast.unaryop, ast.boolop, ast.cmpop,
)
def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    if level or name not in _ALLOWED_MODULES or any(item not in _ALLOWED_ATTRS for item in (fromlist or ())):
        raise ValueError("Import is outside the statistical Python policy.")
    return builtins.__import__(name, globals, locals, fromlist, level)

def _safe_agg(node):
    if isinstance(node, ast.Constant):
        return isinstance(node.value,str) and node.value in _AGGS
    if isinstance(node, (ast.List,ast.Tuple)):
        return all(_safe_agg(n) for n in node.elts)
    if isinstance(node, ast.Dict):
        return all(_safe_agg(n) for n in node.values)
    return False

def _validate(tree):
    for node in ast.walk(tree):
        if not isinstance(node,_ALLOWED_NODES):
            raise ValueError(f"Unsupported Python syntax: {type(node).__name__}. Use vectorized statistical operations.")
        if isinstance(node,ast.Name) and node.id.startswith("_"):
            raise ValueError("Private names are unavailable.")
        if isinstance(node,ast.Attribute):
            if node.attr not in _ALLOWED_ATTRS or isinstance(node.ctx,ast.Store):
                raise ValueError(f"Unsupported statistical attribute: {node.attr}.")
        if isinstance(node,ast.Import):
            if any(a.name not in _ALLOWED_MODULES or (a.asname or "").startswith("_") for a in node.names):
                raise ValueError("Only pandas, NumPy, SciPy stats and math imports are supported.")
        if isinstance(node,ast.ImportFrom):
            if node.level or node.module not in _ALLOWED_MODULES or any(a.name not in _ALLOWED_ATTRS or (a.asname or "").startswith("_") for a in node.names):
                raise ValueError("Unsupported statistical import.")
        if isinstance(node,ast.keyword) and node.arg is None:
            raise ValueError("Dynamic keyword expansion is unavailable.")
        if isinstance(node,ast.Call) and isinstance(node.func,ast.Attribute) and node.func.attr in _DISPATCH:
            # Only static, known reducer names; disallow arbitrary string dispatch.
            method=node.func.attr
            args=[k.value for k in node.keywords if k.arg in ("func","aggfunc")]
            if method!="pivot_table" and node.args: args.append(node.args[0])
            if method=="pivot_table" and not args and len(node.args)>3: args.append(node.args[3])
            if args and not all(_safe_agg(a) for a in args):
                raise ValueError("Use an explicit supported aggregation name.")
            if method!="pivot_table" and not args:
                # Named aggregations can dispatch arbitrary methods as tuple values.
                raise ValueError("Use a supported aggregation such as .agg('sum').")

def run_statistical_code(code, source_frame):
    import pandas as pd
    import numpy as np
    if len(code)>20000:
        raise ValueError("Python code exceeds the 20,000 character limit.")
    tree=ast.parse(code,mode="exec")
    _validate(tree)
    # A new namespace and deep copy prevent cross-question state or mutations.
    scope={"__builtins__":{**_ALLOWED_BUILTINS,"__import__":_safe_import},"df":source_frame.copy(deep=True),"pd":pd,"np":np}
    exec(compile(tree,"<analysis>","exec"),scope,scope)
    if "result" not in scope:
        raise ValueError("Generated code did not assign result.")
    value=scope["result"]
    truncated=False
    if isinstance(value,pd.Series):
        name=str(value.name) if value.name is not None else "value"
        index_names={str(n) for n in value.index.names}
        while name in index_names: name+="_value"
        value=value.reset_index(name=name)
    if isinstance(value,pd.DataFrame):
        truncated=len(value)>5000
        frame=value.head(5000).copy()
        frame.columns=[str(c) for c in frame.columns]
        if len(set(frame.columns))!=len(frame.columns):
            raise ValueError("Result columns are duplicated. Give each result column a unique name.")
        data={"columns":frame.columns.tolist(),"records":json.loads(frame.to_json(orient="records",date_format="iso",double_precision=15)),"truncated":truncated}
    else:
        if isinstance(value,np.generic): value=value.item()
        if value is pd.NA or value is pd.NaT or (isinstance(value,float) and not math.isfinite(value)): value=None
        elif isinstance(value,pd.Timestamp): value=value.isoformat()
        elif isinstance(value,np.ndarray): value=value.tolist()
        data={"columns":["result"],"records":[{"result":value}],"truncated":False}
    # Reject oversized result payloads and unsupported scalar structures.
    payload=json.dumps(data,allow_nan=False)
    if len(payload)>2_000_000:
        raise ValueError("Result exceeds the 2 MB transfer limit. Select fewer columns or rows.")
    return payload
