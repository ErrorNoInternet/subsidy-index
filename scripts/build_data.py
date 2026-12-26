#!/usr/bin/env python3
"""Build data/tasks.json: tasks per month for every plan, model and effort.

Benchmark scores and costs come from the mypriors.com API. Plan allowances are
the constants below, each with a note on its source.

Usage:
  build_data.py [--refresh]
"""

import datetime
import json
import math
import os
import statistics
import sys
import urllib.request

PRIORS_API = "https://mypriors.com/api/tools/get_model"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "data", "tasks.json")
CACHE = os.path.join(HERE, ".priors_cache")
INDEX_ID = "aa-intelligence-index-v5.1.1"
OLD_INDEX_ID = "aa-intelligence-index-v5.0.2"
COST_ID = "aa-cost-per-task-index"
TERMINAL_BENCH_ID = "terminalbench-4.1"
FRONTIERCODE_ID = "frontiercode-2.0-main"
ARENA_ID = "arena-agent"
VALS_ID = "vals-index-v2"
DEEPSEEK_PEAK_HOURS_PER_WEEK = 35
DEEPSEEK_PRICE_RATE = 0.5 + 0.5 * DEEPSEEK_PEAK_HOURS_PER_WEEK / (7 * 24)
DEEPSEEK_FLAT_PEAK_PLANS = {
    "OpenDesign Go",
    "OpenDesign Go Plus",
    "OpenDesign Go Pro",
    "OpenDesign Go Max",
}

WOKEY_LATEST = "measured by wokey, 32 accounts, week to 21 Dec"
WOKEY_PLUS = "measured by wokey, 407 accounts, week to 21 Dec"
WOKEY_MAX = "measured by wokey, 10 accounts, week to 7 Dec"
GLM_CREDITS = "estimate: credits at API prices"
SUBSIDIES = "estimate: mypriors, preliminary"
WOKEY_PRO_100 = "measured by wokey, 11 accounts, week to 21 Dec"
ULTRA = "estimate: quarter of Ultra 20x"
GOOGLE_PRO = "measured by wokey, 23 accounts, 1 to 5 Dec"
HELIUM = "estimate: same as Neon and Hydrogen"
GLM_PRO = "estimate: 6x Lite"
KIMI_MAX = "estimate: measured by wokey on 1 account"
PUBLISHED = "published limit per model"
OPENKODO_ECO = "published limit, at DeepSeek's API price"
FABLE = "estimate: half of the plan, at most"
COMMAND_CODE_BOOST = "estimate: boosted credits"
WOKEY_PRO_200 = "measured by wokey, 36 accounts, week to 21 Dec"
CLAUDE_ULTRA = "measured by wokey, 13 accounts, week to 21 Dec"
CLAUDE_56 = "estimate: same as Claude 5.5"
GOOGLE_ULTRA_20 = "measured by wokey, 33 accounts, 1 to 5 Dec"
GLM_MAX = "estimate: 14x Lite"
KIMI_ULTRA = "estimate: 2x Code Max"
KIMI_FLASH = "estimate: ModelDial, scaled from Kimi Pro"
KIMI_PLUS = "estimate: a seventh of Code Max"
MYPRIORS = "mypriors, read 26 Dec"
MYPRIORS_GLM = "mypriors, read 26 Dec"
MODELDIAL = "ModelDial, read 26 Dec"

WOKEY_ALLOWANCES = {
    ("claude-haiku-5.5", "Claude Pro"): (925.0, WOKEY_LATEST, False),
    ("claude-sonnet-5.5", "Claude Pro"): (925.0, WOKEY_LATEST, False),
    ("claude-opus-5.5", "Claude Pro"): (925.0, WOKEY_LATEST, False),
    ("claude-haiku-5.5", "Claude Max 5x"): (3400.0, WOKEY_MAX, False),
    ("claude-sonnet-5.5", "Claude Max 5x"): (3400.0, WOKEY_MAX, False),
    ("claude-opus-5.5", "Claude Max 5x"): (3400.0, WOKEY_MAX, False),
    ("gpt-6.3-astra", "ChatGPT Plus"): (354.0, WOKEY_PLUS, False),
    ("gpt-6.2-astra", "ChatGPT Plus"): (354.0, WOKEY_PLUS, False),
    ("gpt-6.2-sol", "ChatGPT Plus"): (354.0, WOKEY_PLUS, False),
    ("gpt-6.1-sol", "ChatGPT Plus"): (354.0, WOKEY_PLUS, False),
    ("gpt-6.1-terra", "ChatGPT Plus"): (354.0, WOKEY_PLUS, False),
    ("gpt-6-sol", "ChatGPT Plus"): (354.0, WOKEY_PLUS, False),
    ("gpt-6-luna", "ChatGPT Plus"): (354.0, WOKEY_PLUS, False),
    ("gpt-6.3-astra", "ChatGPT Pro 100"): (4281.0, WOKEY_PRO_100, False),
    ("gpt-6.2-astra", "ChatGPT Pro 100"): (4281.0, WOKEY_PRO_100, False),
    ("gpt-6.2-sol", "ChatGPT Pro 100"): (4281.0, WOKEY_PRO_100, False),
    ("gpt-6.1-sol", "ChatGPT Pro 100"): (4281.0, WOKEY_PRO_100, False),
    ("gpt-6.1-terra", "ChatGPT Pro 100"): (4281.0, WOKEY_PRO_100, False),
    ("gpt-6-sol", "ChatGPT Pro 100"): (4281.0, WOKEY_PRO_100, False),
    ("gpt-6-luna", "ChatGPT Pro 100"): (4281.0, WOKEY_PRO_100, False),
    ("gemini-4-neon", "Google AI Pro"): (526.0, GOOGLE_PRO, False),
    ("gemini-4-hydrogen", "Google AI Pro"): (526.0, GOOGLE_PRO, False),
    ("kimi-k3.1", "Kimi Code Max"): (525.0, KIMI_MAX, True),
    ("claude-haiku-5.5", "Claude Ultra"): (8861.0, CLAUDE_ULTRA, False),
    ("claude-sonnet-5.5", "Claude Ultra"): (8861.0, CLAUDE_ULTRA, False),
    ("claude-opus-5.5", "Claude Ultra"): (8861.0, CLAUDE_ULTRA, False),
    ("gpt-6.3-astra", "ChatGPT Pro 200"): (5111.0, WOKEY_PRO_200, False),
    ("gpt-6.2-astra", "ChatGPT Pro 200"): (5111.0, WOKEY_PRO_200, False),
    ("gpt-6.2-sol", "ChatGPT Pro 200"): (5111.0, WOKEY_PRO_200, False),
    ("gpt-6.1-sol", "ChatGPT Pro 200"): (5111.0, WOKEY_PRO_200, False),
    ("gpt-6.1-terra", "ChatGPT Pro 200"): (5111.0, WOKEY_PRO_200, False),
    ("gpt-6-sol", "ChatGPT Pro 200"): (5111.0, WOKEY_PRO_200, False),
    ("gpt-6-luna", "ChatGPT Pro 200"): (5111.0, WOKEY_PRO_200, False),
    ("gemini-4-neon", "Google AI Ultra 20x"): (9527.0, GOOGLE_ULTRA_20, False),
    ("gemini-4-hydrogen", "Google AI Ultra 20x"): (9527.0, GOOGLE_ULTRA_20, False),
}

MYPRIORS_ALLOWANCES = {
    ("gpt-6-luna", "ChatGPT Plus"): (135.3, MYPRIORS, False),
    ("gpt-6-sol", "ChatGPT Plus"): (262.0, MYPRIORS, False),
    ("gpt-6.1-sol", "ChatGPT Plus"): (212.0, MYPRIORS, False),
    ("gpt-6.1-terra", "ChatGPT Plus"): (186.0, MYPRIORS, True),
    ("gpt-6.2-astra", "ChatGPT Plus"): (153.1, MYPRIORS, False),
    ("gpt-6.2-sol", "ChatGPT Plus"): (186.0, MYPRIORS, False),
    ("gpt-6.3-astra", "ChatGPT Plus"): (459.4, MYPRIORS, True),
    ("gpt-6-luna", "ChatGPT Pro 100"): (1352.8, MYPRIORS, False),
    ("gpt-6-sol", "ChatGPT Pro 100"): (2964.0, MYPRIORS, False),
    ("gpt-6.1-sol", "ChatGPT Pro 100"): (2110.0, MYPRIORS, False),
    ("gpt-6.1-terra", "ChatGPT Pro 100"): (2180.0, MYPRIORS, True),
    ("gpt-6.2-astra", "ChatGPT Pro 100"): (1760.0, MYPRIORS, False),
    ("gpt-6.2-sol", "ChatGPT Pro 100"): (2180.0, MYPRIORS, False),
    ("gpt-6.3-astra", "ChatGPT Pro 100"): (5210.2, MYPRIORS, True),
    ("claude-fable-5.2", "Claude Max 5x"): (1230.0, MYPRIORS, True),
    ("claude-haiku-5.5", "Claude Max 5x"): (3840.0, MYPRIORS, False),
    ("claude-opus-5.5", "Claude Max 5x"): (5730.0, MYPRIORS, False),
    ("claude-sonnet-5.5", "Claude Max 5x"): (4210.2, MYPRIORS, False),
    ("claude-opus-5.6", "Claude Max 5x"): (5730.0, MYPRIORS, True),
    ("claude-sonnet-5.6", "Claude Max 5x"): (4210.2, MYPRIORS, True),
    ("claude-haiku-5.5", "Claude Pro"): (934.0, MYPRIORS, False),
    ("claude-opus-5.5", "Claude Pro"): (1178.0, MYPRIORS, False),
    ("claude-sonnet-5.5", "Claude Pro"): (838.0, MYPRIORS, False),
    ("claude-opus-5.6", "Claude Pro"): (1178.0, MYPRIORS, True),
    ("claude-sonnet-5.6", "Claude Pro"): (838.0, MYPRIORS, True),
    ("glm-5.3", "GLM Coding Lite"): (127.4, MYPRIORS_GLM, False),
    ("glm-5.3-flash", "GLM Coding Lite"): (44.2, MYPRIORS_GLM, False),
    ("glm-5.3", "GLM Coding Pro"): (764.3, MYPRIORS_GLM, False),
    ("glm-5.3-flash", "GLM Coding Pro"): (264.9, MYPRIORS_GLM, False),
    ("gemini-4-helium", "Google AI Pro"): (520.7, MYPRIORS, False),
    ("gemini-4-hydrogen", "Google AI Pro"): (521.7, MYPRIORS, False),
    ("gemini-4-neon", "Google AI Pro"): (521.7, MYPRIORS, False),
    ("gemini-4-helium", "Google AI Ultra 5x"): (2607.7, MYPRIORS, False),
    ("gemini-4-hydrogen", "Google AI Ultra 5x"): (2609.8, MYPRIORS, False),
    ("gemini-4-neon", "Google AI Ultra 5x"): (2609.8, MYPRIORS, False),
    ("kimi-k3.1", "Kimi Code Max"): (653.4, MYPRIORS, False),
    ("kimi-k3.1", "Kimi Plus"): (45.6, MYPRIORS, False),
    ("qwen-3.8-max", "Qwen Token Standard"): (140.6, MYPRIORS, True),
    ("qwen-4-max", "Qwen Token Standard"): (87.8, MYPRIORS, True),
    ("gpt-6.3-astra", "ChatGPT Pro 200"): (10480.0, MYPRIORS, False),
    ("gpt-6-sol", "ChatGPT Pro 200"): (5904.1, MYPRIORS, False),
    ("gpt-6.2-sol", "ChatGPT Pro 200"): (4480.0, MYPRIORS, False),
    ("gpt-6.1-terra", "ChatGPT Pro 200"): (4480.0, MYPRIORS, True),
    ("gpt-6.1-sol", "ChatGPT Pro 200"): (4168.0, MYPRIORS, False),
    ("gpt-6.2-astra", "ChatGPT Pro 200"): (3540.0, MYPRIORS, False),
    ("gpt-6-luna", "ChatGPT Pro 200"): (2705.7, MYPRIORS, False),
    ("claude-opus-5.5", "Claude Ultra"): (11720.0, MYPRIORS, False),
    ("claude-sonnet-5.5", "Claude Ultra"): (8539.7, MYPRIORS, False),
    ("claude-opus-5.6", "Claude Ultra"): (11720.0, MYPRIORS, True),
    ("claude-sonnet-5.6", "Claude Ultra"): (8539.7, MYPRIORS, True),
    ("claude-haiku-5.5", "Claude Ultra"): (7679.9, MYPRIORS, True),
    ("claude-fable-5.2", "Claude Ultra"): (2460.0, MYPRIORS, True),
    ("gemini-4-neon", "Google AI Ultra 20x"): (10439.5, MYPRIORS, False),
    ("gemini-4-hydrogen", "Google AI Ultra 20x"): (10439.5, MYPRIORS, False),
    ("gemini-4-helium", "Google AI Ultra 20x"): (10415.6, MYPRIORS, False),
    ("glm-5.3", "GLM Coding Max"): (1783.8, MYPRIORS_GLM, False),
    ("glm-5.3-flash", "GLM Coding Max"): (618.0, MYPRIORS_GLM, False),
    ("kimi-k3.1", "Kimi Ultra"): (1293.5, MYPRIORS, False),
}

MODELDIAL_ALLOWANCES = {
    ("gpt-6-sol", "ChatGPT Plus"): (286.0, MODELDIAL, False),
    ("gpt-6.1-sol", "ChatGPT Plus"): (202.8, MODELDIAL, False),
    ("gpt-6.1-terra", "ChatGPT Plus"): (202.8, MODELDIAL, False),
    ("gpt-6.2-astra", "ChatGPT Plus"): (204.29, MODELDIAL, False),
    ("gpt-6.2-sol", "ChatGPT Plus"): (228.8, MODELDIAL, False),
    ("gpt-6.3-astra", "ChatGPT Plus"): (428.13, MODELDIAL, False),
    ("gpt-6-sol", "ChatGPT Pro 100"): (2878.82, MODELDIAL, True),
    ("gpt-6.1-sol", "ChatGPT Pro 100"): (2084.0, MODELDIAL, True),
    ("gpt-6.1-terra", "ChatGPT Pro 100"): (2084.0, MODELDIAL, True),
    ("gpt-6.2-astra", "ChatGPT Pro 100"): (2069.29, MODELDIAL, True),
    ("gpt-6.2-sol", "ChatGPT Pro 100"): (2317.6, MODELDIAL, True),
    ("gpt-6.3-astra", "ChatGPT Pro 100"): (2374.67, MODELDIAL, True),
    ("claude-fable-5.2", "Claude Max 5x"): (1564.77, MODELDIAL, False),
    ("claude-opus-5.5", "Claude Max 5x"): (5725.0, MODELDIAL, False),
    ("claude-opus-5.6", "Claude Max 5x"): (4191.21, MODELDIAL, False),
    ("claude-sonnet-5.5", "Claude Max 5x"): (5919.0, MODELDIAL, False),
    ("claude-sonnet-5.6", "Claude Max 5x"): (3151.96, MODELDIAL, False),
    ("claude-opus-5.5", "Claude Pro"): (1178.0, MODELDIAL, False),
    ("claude-opus-5.6", "Claude Pro"): (838.24, MODELDIAL, True),
    ("claude-sonnet-5.5", "Claude Pro"): (1241.0, MODELDIAL, False),
    ("claude-sonnet-5.6", "Claude Pro"): (630.39, MODELDIAL, True),
    ("glm-5.3", "GLM Coding Lite"): (150.05, MODELDIAL, False),
    ("glm-5.3-flash", "GLM Coding Lite"): (51.12, MODELDIAL, False),
    ("glm-5.4", "GLM Coding Lite"): (228.1, MODELDIAL, False),
    ("glm-5.3", "GLM Coding Pro"): (900.3, MODELDIAL, False),
    ("glm-5.3-flash", "GLM Coding Pro"): (306.73, MODELDIAL, False),
    ("glm-5.4", "GLM Coding Pro"): (1368.63, MODELDIAL, False),
    ("gemini-4-helium", "Google AI Pro"): (455.56, MODELDIAL, False),
    ("gemini-4-hydrogen", "Google AI Pro"): (455.56, MODELDIAL, False),
    ("gemini-4-neon", "Google AI Pro"): (455.56, MODELDIAL, False),
    ("gemini-4-helium", "Google AI Ultra 5x"): (2372.5, MODELDIAL, False),
    ("gemini-4-hydrogen", "Google AI Ultra 5x"): (2372.5, MODELDIAL, False),
    ("gemini-4-neon", "Google AI Ultra 5x"): (2372.5, MODELDIAL, False),
    ("kimi-k3.1", "Kimi Code Max"): (521.49, MODELDIAL, False),
    ("kimi-k3.2-flash", "Kimi Code Max"): (275.86, MODELDIAL, True),
    ("kimi-k3.1", "Kimi Plus"): (74.5, MODELDIAL, False),
    ("kimi-k3.2-flash", "Kimi Plus"): (39.41, MODELDIAL, True),
    ("minimax-m3.1", "MiniMax Token Plus"): (153.37, MODELDIAL, False),
    ("gpt-6.3-astra", "ChatGPT Pro 200"): (4749.33, MODELDIAL, False),
    ("gpt-6.2-sol", "ChatGPT Pro 200"): (4635.2, MODELDIAL, False),
    ("gpt-6.2-astra", "ChatGPT Pro 200"): (4138.57, MODELDIAL, False),
    ("gpt-6-sol", "ChatGPT Pro 200"): (5757.63, MODELDIAL, False),
    ("gpt-6.1-sol", "ChatGPT Pro 200"): (4168.0, MODELDIAL, False),
    ("gpt-6.1-terra", "ChatGPT Pro 200"): (4168.0, MODELDIAL, False),
    ("claude-opus-5.5", "Claude Ultra"): (11726.0, MODELDIAL, False),
    ("claude-opus-5.6", "Claude Ultra"): (8382.41, MODELDIAL, True),
    ("claude-sonnet-5.5", "Claude Ultra"): (12529.0, MODELDIAL, False),
    ("claude-sonnet-5.6", "Claude Ultra"): (6303.92, MODELDIAL, True),
    ("claude-fable-5.2", "Claude Ultra"): (3054.57, MODELDIAL, False),
    ("gemini-4-neon", "Google AI Ultra 20x"): (9490.0, MODELDIAL, False),
    ("gemini-4-hydrogen", "Google AI Ultra 20x"): (9490.0, MODELDIAL, False),
    ("gemini-4-helium", "Google AI Ultra 20x"): (9490.0, MODELDIAL, False),
    ("glm-5.4", "GLM Coding Max"): (3193.46, MODELDIAL, False),
    ("glm-5.3", "GLM Coding Max"): (2100.7, MODELDIAL, False),
    ("glm-5.3-flash", "GLM Coding Max"): (715.71, MODELDIAL, False),
    ("kimi-k3.1", "Kimi Ultra"): (1042.98, MODELDIAL, False),
    ("kimi-k3.2-flash", "Kimi Ultra"): (551.71, MODELDIAL, True),
}

ALLOWANCE_SOURCES = {
    "wokey": WOKEY_ALLOWANCES,
    "mypriors": MYPRIORS_ALLOWANCES,
    "modeldial": MODELDIAL_ALLOWANCES,
}

VENDOR_PLANS = {
    "Command Code GOAT",
    "Command Code Max 10x",
    "OpenCode Go",
    "OpenKodo Lite",
    "OpenKodo Go",
    "OpenKodo Pro",
    "OpenDesign Go",
    "OpenDesign Go Plus",
    "OpenDesign Go Pro",
    "OpenDesign Go Max",
}

MODELS = [
    ("claude-haiku-5.5", "Claude Pro", 20.0, 925.0, WOKEY_LATEST),
    ("claude-sonnet-5.5", "Claude Pro", 20.0, 925.0, WOKEY_LATEST),
    ("claude-opus-5.5", "Claude Pro", 20.0, 925.0, WOKEY_LATEST),
    ("claude-sonnet-5.6", "Claude Pro", 20.0, 925.0, CLAUDE_56),
    ("claude-opus-5.6", "Claude Pro", 20.0, 925.0, CLAUDE_56),
    ("gpt-6.3-astra", "ChatGPT Plus", 20.0, 354.0, WOKEY_PLUS),
    ("gpt-6.2-astra", "ChatGPT Plus", 20.0, 354.0, WOKEY_PLUS),
    ("gpt-6.2-sol", "ChatGPT Plus", 20.0, 354.0, WOKEY_PLUS),
    ("gpt-6.1-sol", "ChatGPT Plus", 20.0, 354.0, WOKEY_PLUS),
    ("gpt-6.1-terra", "ChatGPT Plus", 20.0, 354.0, WOKEY_PLUS),
    ("gpt-6-sol", "ChatGPT Plus", 20.0, 354.0, WOKEY_PLUS),
    ("gpt-6-luna", "ChatGPT Plus", 20.0, 354.0, WOKEY_PLUS),
    ("claude-haiku-5.5", "Claude Max 5x", 100.0, 3400.0, WOKEY_MAX),
    ("claude-sonnet-5.5", "Claude Max 5x", 100.0, 3400.0, WOKEY_MAX),
    ("claude-opus-5.5", "Claude Max 5x", 100.0, 3400.0, WOKEY_MAX),
    ("claude-sonnet-5.6", "Claude Max 5x", 100.0, 3400.0, CLAUDE_56),
    ("claude-opus-5.6", "Claude Max 5x", 100.0, 3400.0, CLAUDE_56),
    ("gpt-6.3-astra", "ChatGPT Pro 100", 100.0, 4281.0, WOKEY_PRO_100),
    ("gpt-6.2-astra", "ChatGPT Pro 100", 100.0, 4281.0, WOKEY_PRO_100),
    ("gpt-6.2-sol", "ChatGPT Pro 100", 100.0, 4281.0, WOKEY_PRO_100),
    ("gpt-6.1-sol", "ChatGPT Pro 100", 100.0, 4281.0, WOKEY_PRO_100),
    ("gpt-6.1-terra", "ChatGPT Pro 100", 100.0, 4281.0, WOKEY_PRO_100),
    ("gpt-6-sol", "ChatGPT Pro 100", 100.0, 4281.0, WOKEY_PRO_100),
    ("gpt-6-luna", "ChatGPT Pro 100", 100.0, 4281.0, WOKEY_PRO_100),
    ("claude-fable-5.2", "Claude Max 5x", 100.0, 1700.0, FABLE),
    ("claude-fable-5.2", "Command Code Max 10x", 100.0, 100.0, PUBLISHED),
    ("gemini-4-neon", "Google AI Ultra 5x", 99.99, 2382.0, ULTRA),
    ("deepseek-v4.1-flash-1214", "Command Code GOAT", 10.0, 100.0, COMMAND_CODE_BOOST),
    ("deepseek-v4-pro-0813", "Command Code GOAT", 10.0, 20.0, PUBLISHED),
    ("glm-5.3-flash", "Command Code GOAT", 10.0, 100.0, COMMAND_CODE_BOOST),
    ("glm-5.3", "Command Code GOAT", 10.0, 60.0, COMMAND_CODE_BOOST),
    ("glm-5.4", "Command Code GOAT", 10.0, 15.0, PUBLISHED),
    ("kimi-k3.1", "Command Code GOAT", 10.0, 60.0, COMMAND_CODE_BOOST),
    ("minimax-m3.1", "Command Code GOAT", 10.0, 20.0, PUBLISHED),
    ("minimax-m4", "Command Code GOAT", 10.0, 20.0, PUBLISHED),
    ("qwen-4-max", "Command Code GOAT", 10.0, 15.0, PUBLISHED),
    ("qwen-3.8-max", "Command Code GOAT", 10.0, 20.0, PUBLISHED),
    ("claude-haiku-5.5", "Command Code GOAT", 10.0, 20.0, PUBLISHED),
    ("claude-sonnet-5.5", "Command Code GOAT", 10.0, 10.0, PUBLISHED),
    ("claude-sonnet-5.6", "Command Code GOAT", 10.0, 10.0, PUBLISHED),
    ("gemini-4-helium", "Command Code GOAT", 10.0, 15.0, PUBLISHED),
    ("gpt-6-luna", "Command Code GOAT", 10.0, 20.0, PUBLISHED),
    ("hy-4", "Command Code GOAT", 10.0, 20.0, PUBLISHED),
    ("hy-4-flash", "Command Code GOAT", 10.0, 15.0, PUBLISHED),
    ("deepseek-v4.1-flash-1214", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("deepseek-v4-pro-0813", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("glm-5.3-flash", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("glm-5.3", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("glm-5.4", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("kimi-k3.1", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("minimax-m3.1", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("minimax-m4", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("qwen-4-max", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("qwen-3.8-max", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("claude-haiku-5.5", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("claude-sonnet-5.5", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("claude-sonnet-5.6", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("gemini-4-helium", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("gpt-6-luna", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("hy-4", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("hy-4-flash", "Command Code Max 10x", 100.0, 150.0, PUBLISHED),
    ("claude-opus-5.5", "Command Code Max 10x", 100.0, 100.0, PUBLISHED),
    ("claude-opus-5.6", "Command Code Max 10x", 100.0, 100.0, PUBLISHED),
    ("gemini-4-neon", "Command Code Max 10x", 100.0, 100.0, PUBLISHED),
    ("gpt-6.3-astra", "Command Code Max 10x", 100.0, 100.0, PUBLISHED),
    ("gpt-6.2-astra", "Command Code Max 10x", 100.0, 100.0, PUBLISHED),
    ("gpt-6.2-sol", "Command Code Max 10x", 100.0, 100.0, PUBLISHED),
    ("gpt-6.1-sol", "Command Code Max 10x", 100.0, 100.0, PUBLISHED),
    ("gpt-6.1-terra", "Command Code Max 10x", 100.0, 100.0, PUBLISHED),
    ("gpt-6-sol", "Command Code Max 10x", 100.0, 100.0, PUBLISHED),
    ("gemini-4-hydrogen", "Google AI Ultra 5x", 99.99, 2382.0, ULTRA),
    ("gemini-4-helium", "Google AI Ultra 5x", 99.99, 2382.0, HELIUM),
    ("glm-5.4", "GLM Coding Pro", 74.7, 1368.0, GLM_PRO),
    ("glm-5.3", "GLM Coding Pro", 74.7, 894.0, GLM_PRO),
    ("glm-5.3-flash", "GLM Coding Pro", 74.7, 306.0, GLM_PRO),
    ("kimi-k3.1", "Kimi Code Max", 97.1, 525.0, KIMI_MAX),
    ("kimi-k3.2-flash", "Kimi Code Max", 97.1, 275.86, KIMI_FLASH),
    (
        "gemini-4-neon",
        "Google AI Pro",
        19.99,
        526.0,
        GOOGLE_PRO,
    ),
    (
        "gemini-4-hydrogen",
        "Google AI Pro",
        19.99,
        526.0,
        GOOGLE_PRO,
    ),
    (
        "gemini-4-helium",
        "Google AI Pro",
        19.99,
        526.0,
        HELIUM,
    ),
    ("deepseek-v4.1-flash-1214", "OpenCode Go", 10.0, 100.0, PUBLISHED),
    ("glm-5.3", "OpenCode Go", 10.0, 200.0, PUBLISHED),
    ("glm-5.3-flash", "OpenCode Go", 10.0, 60.0, PUBLISHED),
    ("glm-5.4", "OpenCode Go", 10.0, 15.0, PUBLISHED),
    ("minimax-m4", "OpenCode Go", 10.0, 15.0, PUBLISHED),
    ("minimax-m3.1", "OpenCode Go", 10.0, 20.0, PUBLISHED),
    ("deepseek-v4-pro-0813", "OpenCode Go", 10.0, 15.0, PUBLISHED),
    ("hy-4", "OpenCode Go", 10.0, 60.0, PUBLISHED),
    ("claude-haiku-5.5", "OpenCode Go", 10.0, 15.0, PUBLISHED),
    ("gpt-6-luna", "OpenCode Go", 10.0, 15.0, PUBLISHED),
    ("qwen-4-max", "OpenCode Go", 10.0, 15.0, PUBLISHED),
    ("qwen-3.8-max", "OpenCode Go", 10.0, 15.0, PUBLISHED),
    (
        "kimi-k3.1",
        "OpenCode Go",
        10.0,
        60.0,
        "promo limit",
    ),
    ("kimi-k3.2-flash", "OpenCode Go", 10.0, 15.0, PUBLISHED),
    ("glm-5.4", "GLM Coding Lite", 18.0, 228.0, GLM_CREDITS),
    ("glm-5.3", "GLM Coding Lite", 18.0, 149.0, GLM_CREDITS),
    ("glm-5.3-flash", "GLM Coding Lite", 18.0, 51.0, GLM_CREDITS),
    (
        "kimi-k3.1",
        "Kimi Plus",
        19.0,
        75.0,
        KIMI_PLUS,
    ),
    ("kimi-k3.2-flash", "Kimi Plus", 19.0, 39.41, KIMI_FLASH),
    ("minimax-m4", "MiniMax Token Plus", 22.0, 125.0, "estimate: same as MiniMax M3"),
    (
        "minimax-m3.1",
        "MiniMax Token Plus",
        22.0,
        125.0,
        "estimate: same as MiniMax M3",
    ),
    (
        "deepseek-v4.1-flash-1214",
        "MiniMax Token Plus",
        22.0,
        125.0,
        "estimate: same as MiniMax M3",
    ),
    ("deepseek-v4.1-flash-1214", "OpenKodo Lite", 4.99, 60.0, PUBLISHED),
    ("glm-5.3-flash", "OpenKodo Lite", 4.99, 45.0, PUBLISHED),
    ("glm-5.3", "OpenKodo Lite", 4.99, 35.0, PUBLISHED),
    ("deepseek-v4-pro-0813", "OpenKodo Lite", 4.99, 5.0, PUBLISHED),
    ("hy-4", "OpenKodo Lite", 4.99, 5.0, PUBLISHED),
    ("hy-4-flash", "OpenKodo Lite", 4.99, 5.0, PUBLISHED),
    ("deepseek-v4.1-flash-1214", "OpenKodo Go", 9.9, 120.0, PUBLISHED),
    ("deepseek-v4.1-flash-eco", "OpenKodo Go", 9.9, 50.0, OPENKODO_ECO),
    ("glm-5.3-flash", "OpenKodo Go", 9.9, 90.0, PUBLISHED),
    ("glm-5.3", "OpenKodo Go", 9.9, 75.0, PUBLISHED),
    ("minimax-m4", "OpenKodo Go", 9.9, 40.0, PUBLISHED),
    ("claude-haiku-5.5", "OpenKodo Go", 9.9, 25.0, PUBLISHED),
    ("deepseek-v4-pro-0813", "OpenKodo Go", 9.9, 15.0, PUBLISHED),
    ("hy-4", "OpenKodo Go", 9.9, 10.0, PUBLISHED),
    ("hy-4-flash", "OpenKodo Go", 9.9, 10.0, PUBLISHED),
    ("deepseek-v4.1-flash-1214", "OpenKodo Pro", 19.9, 250.0, PUBLISHED),
    ("deepseek-v4.1-flash-eco", "OpenKodo Pro", 19.9, 100.0, OPENKODO_ECO),
    ("glm-5.3-flash", "OpenKodo Pro", 19.9, 180.0, PUBLISHED),
    ("glm-5.3", "OpenKodo Pro", 19.9, 150.0, PUBLISHED),
    ("minimax-m4", "OpenKodo Pro", 19.9, 80.0, PUBLISHED),
    ("claude-haiku-5.5", "OpenKodo Pro", 19.9, 50.0, PUBLISHED),
    ("deepseek-v4-pro-0813", "OpenKodo Pro", 19.9, 30.0, PUBLISHED),
    ("hy-4", "OpenKodo Pro", 19.9, 20.0, PUBLISHED),
    ("hy-4-flash", "OpenKodo Pro", 19.9, 20.0, PUBLISHED),
    ("deepseek-v4.1-flash-1214", "OpenDesign Go", 10.0, 140.0, PUBLISHED),
    ("deepseek-v4.1-flash-eco", "OpenDesign Go", 10.0, 220.0, PUBLISHED),
    ("deepseek-v4-pro-0813", "OpenDesign Go", 10.0, 60.0, PUBLISHED),
    ("glm-5.3-flash", "OpenDesign Go", 10.0, 60.0, PUBLISHED),
    ("minimax-m3.1", "OpenDesign Go", 10.0, 60.0, PUBLISHED),
    ("minimax-m4", "OpenDesign Go", 10.0, 60.0, PUBLISHED),
    ("claude-haiku-5.5", "OpenDesign Go", 10.0, 15.0, PUBLISHED),
    ("gpt-6-luna", "OpenDesign Go", 10.0, 15.0, PUBLISHED),
    ("kimi-k3.2-flash", "OpenDesign Go", 10.0, 100.0, PUBLISHED),
    ("kimi-k3.2-flash-eco", "OpenDesign Go", 10.0, 140.0, PUBLISHED),
    ("hy-4", "OpenDesign Go", 10.0, 60.0, PUBLISHED),
    ("hy-4-flash", "OpenDesign Go", 10.0, 60.0, PUBLISHED),
    ("deepseek-v4.1-flash-1214", "OpenDesign Go Plus", 20.0, 190.0, PUBLISHED),
    ("deepseek-v4.1-flash-eco", "OpenDesign Go Plus", 20.0, 290.0, PUBLISHED),
    ("deepseek-v4-pro-0813", "OpenDesign Go Plus", 20.0, 80.0, PUBLISHED),
    ("glm-5.3-flash", "OpenDesign Go Plus", 20.0, 80.0, PUBLISHED),
    ("minimax-m3.1", "OpenDesign Go Plus", 20.0, 80.0, PUBLISHED),
    ("minimax-m4", "OpenDesign Go Plus", 20.0, 80.0, PUBLISHED),
    ("claude-haiku-5.5", "OpenDesign Go Plus", 20.0, 20.0, PUBLISHED),
    ("gpt-6-luna", "OpenDesign Go Plus", 20.0, 20.0, PUBLISHED),
    ("kimi-k3.2-flash", "OpenDesign Go Plus", 20.0, 130.0, PUBLISHED),
    ("kimi-k3.2-flash-eco", "OpenDesign Go Plus", 20.0, 190.0, PUBLISHED),
    ("hy-4", "OpenDesign Go Plus", 20.0, 80.0, PUBLISHED),
    ("hy-4-flash", "OpenDesign Go Plus", 20.0, 80.0, PUBLISHED),
    ("deepseek-v4.1-flash-1214", "OpenDesign Go Pro", 100.0, 425.0, PUBLISHED),
    ("deepseek-v4.1-flash-eco", "OpenDesign Go Pro", 100.0, 660.0, PUBLISHED),
    ("deepseek-v4-pro-0813", "OpenDesign Go Pro", 100.0, 180.0, PUBLISHED),
    ("glm-5.3-flash", "OpenDesign Go Pro", 100.0, 180.0, PUBLISHED),
    ("minimax-m3.1", "OpenDesign Go Pro", 100.0, 180.0, PUBLISHED),
    ("minimax-m4", "OpenDesign Go Pro", 100.0, 180.0, PUBLISHED),
    ("claude-haiku-5.5", "OpenDesign Go Pro", 100.0, 45.0, PUBLISHED),
    ("gpt-6-luna", "OpenDesign Go Pro", 100.0, 45.0, PUBLISHED),
    ("kimi-k3.2-flash", "OpenDesign Go Pro", 100.0, 300.0, PUBLISHED),
    ("hy-4", "OpenDesign Go Pro", 100.0, 180.0, PUBLISHED),
    ("hy-4-flash", "OpenDesign Go Pro", 100.0, 180.0, PUBLISHED),
    ("deepseek-v4.1-flash-1214", "OpenDesign Go Max", 200.0, 710.0, PUBLISHED),
    ("deepseek-v4.1-flash-eco", "OpenDesign Go Max", 200.0, 1110.0, PUBLISHED),
    ("deepseek-v4-pro-0813", "OpenDesign Go Max", 200.0, 300.0, PUBLISHED),
    ("glm-5.3-flash", "OpenDesign Go Max", 200.0, 300.0, PUBLISHED),
    ("minimax-m3.1", "OpenDesign Go Max", 200.0, 300.0, PUBLISHED),
    ("minimax-m4", "OpenDesign Go Max", 200.0, 300.0, PUBLISHED),
    ("claude-haiku-5.5", "OpenDesign Go Max", 200.0, 75.0, PUBLISHED),
    ("gpt-6-luna", "OpenDesign Go Max", 200.0, 75.0, PUBLISHED),
    ("kimi-k3.2-flash", "OpenDesign Go Max", 200.0, 500.0, PUBLISHED),
    ("hy-4", "OpenDesign Go Max", 200.0, 300.0, PUBLISHED),
    ("hy-4-flash", "OpenDesign Go Max", 200.0, 300.0, PUBLISHED),
    ("qwen-4-max", "Qwen Token Standard", 18.0, 88.0, SUBSIDIES),
    ("qwen-3.8-max", "Qwen Token Standard", 18.0, 141.0, SUBSIDIES),
    ("claude-haiku-5.5", "Claude Ultra", 200.0, 8861.0, CLAUDE_ULTRA),
    ("claude-sonnet-5.5", "Claude Ultra", 200.0, 8861.0, CLAUDE_ULTRA),
    ("claude-opus-5.5", "Claude Ultra", 200.0, 8861.0, CLAUDE_ULTRA),
    ("claude-sonnet-5.6", "Claude Ultra", 200.0, 8861.0, CLAUDE_56),
    ("claude-opus-5.6", "Claude Ultra", 200.0, 8861.0, CLAUDE_56),
    ("claude-fable-5.2", "Claude Ultra", 200.0, 4430.5, FABLE),
    ("gpt-6.3-astra", "ChatGPT Pro 200", 200.0, 5111.0, WOKEY_PRO_200),
    ("gpt-6.2-astra", "ChatGPT Pro 200", 200.0, 5111.0, WOKEY_PRO_200),
    ("gpt-6.2-sol", "ChatGPT Pro 200", 200.0, 5111.0, WOKEY_PRO_200),
    ("gpt-6.1-sol", "ChatGPT Pro 200", 200.0, 5111.0, WOKEY_PRO_200),
    ("gpt-6.1-terra", "ChatGPT Pro 200", 200.0, 5111.0, WOKEY_PRO_200),
    ("gpt-6-sol", "ChatGPT Pro 200", 200.0, 5111.0, WOKEY_PRO_200),
    ("gpt-6-luna", "ChatGPT Pro 200", 200.0, 5111.0, WOKEY_PRO_200),
    ("gemini-4-neon", "Google AI Ultra 20x", 199.99, 9527.0, GOOGLE_ULTRA_20),
    ("gemini-4-hydrogen", "Google AI Ultra 20x", 199.99, 9527.0, GOOGLE_ULTRA_20),
    ("gemini-4-helium", "Google AI Ultra 20x", 199.99, 9527.0, HELIUM),
    ("glm-5.4", "GLM Coding Max", 149.7, 3192.0, GLM_MAX),
    ("glm-5.3", "GLM Coding Max", 149.7, 2086.0, GLM_MAX),
    ("glm-5.3-flash", "GLM Coding Max", 149.7, 714.0, GLM_MAX),
    ("kimi-k3.1", "Kimi Ultra", 194.3, 1050.0, KIMI_ULTRA),
    ("kimi-k3.2-flash", "Kimi Ultra", 194.3, 551.71, KIMI_FLASH),
]

WEEKS_PER_MONTH = 52 / 12

MAX_WEEK_SHARE = {
    "ChatGPT Plus": 1 / WEEKS_PER_MONTH,
    "ChatGPT Pro 100": 1 / WEEKS_PER_MONTH,
    "ChatGPT Pro 200": 1 / WEEKS_PER_MONTH,
    "Claude Max 5x": 1 / WEEKS_PER_MONTH,
    "Claude Ultra": 1 / WEEKS_PER_MONTH,
    "Claude Pro": 1 / WEEKS_PER_MONTH,
    "GLM Coding Lite": 1 / WEEKS_PER_MONTH,
    "Google AI Pro": 1 / WEEKS_PER_MONTH,
    "Google AI Ultra 5x": 1 / WEEKS_PER_MONTH,
    "Google AI Ultra 20x": 1 / WEEKS_PER_MONTH,
    "GLM Coding Pro": 1 / WEEKS_PER_MONTH,
    "GLM Coding Max": 1 / WEEKS_PER_MONTH,
    "Kimi Code Max": 1.0,
    "Kimi Ultra": 1.0,
    "Command Code GOAT": 0.5,
    "Command Code Max 10x": 0.6,
    "Kimi Plus": 1.0,
    "OpenCode Go": 0.5,
    "OpenKodo Lite": 0.30,
    "OpenKodo Go": 0.30,
    "OpenKodo Pro": 0.30,
    "Qwen Token Standard": 1.0,
}

ARENA_LEADERBOARD = {
    ("claude-fable-5.2", "max"): (1453, 11.02),
    ("claude-haiku-5.5", "high"): (1114, 0.12),
    ("claude-opus-5.5", "high"): (1291, 2.36),
    ("claude-opus-5.5", "max"): (1391, 7.49),
    ("claude-opus-5.6", "high"): (1369, 2.66),
    ("claude-sonnet-5.5", "high"): (1235, 0.95),
    ("claude-sonnet-5.5", "max"): (1294, 4.34),
    ("claude-sonnet-5.6", "max"): (1345, 2.86),
    ("deepseek-v4.1-flash-1214", "max"): (1158, 0.16),
    ("gemini-4-helium", "xhigh"): (1287, 1.13),
    ("gemini-4-hydrogen", "xhigh"): (1269, 1.51),
    ("gemini-4-neon", "xhigh"): (1340, 2.55),
    ("glm-5.3", "max"): (1105, 1.18),
    ("glm-5.3-flash", "max"): (1072, 0.18),
    ("glm-5.4", "max"): (1136, 1.01),
    ("gpt-6-luna", "low"): (1017, 0.01),
    ("gpt-6-luna", "max"): (1096, 0.1),
    ("gpt-6-luna", "medium"): (1053, 0.03),
    ("gpt-6-sol", "max"): (1179, 2.02),
    ("gpt-6.1-sol", "max"): (1238, 1.2),
    ("gpt-6.1-sol", "medium"): (1207, 0.43),
    ("gpt-6.1-terra", "max"): (1239, 0.97),
    ("gpt-6.1-terra", "medium"): (1170, 0.18),
    ("gpt-6.2-astra", "max"): (1251, 3.6),
    ("gpt-6.2-sol", "max"): (1226, 1.06),
    ("gpt-6.3-astra", "max"): (1399, 3.95),
    ("gpt-6.3-astra", "medium"): (1314, 0.79),
    ("hy-4", "high"): (1150, 0.57),
    ("hy-4-flash", "high"): (1061, 0.03),
    ("kimi-k3.1", "max"): (1160, 1.43),
    ("kimi-k3.2-flash", "max"): (1225, 0.33),
    ("minimax-m3.1", "max"): (1049, 0.27),
    ("minimax-m4", "max"): (1218, 0.66),
    ("qwen-3.8-max", "xhigh"): (1104, 1.59),
    ("qwen-4-max", "xhigh"): (1170, 1.91),
}

AA_WEIGHT = 1.0
SOURCE_WEIGHTS = {"terminal_bench": 0.5, "frontiercode": 1.0, "arena": 2.0}
EFFORT_FADE = 0.5
MIN_BRIDGE_MODELS = 3
EFFORT_ORDER = [
    "none",
    "minimal",
    "low",
    "medium",
    "high",
    "xhigh",
    "max",
    "persistent",
]

PROXY_BENCHMARKS = {
    "kimi-k3.1": "frontiercode-2.0-main",
}

EFFORT_ALIASES = {"hy-4": {"default": "high"}}

BENCHMARK_IDS = {
    "deepseek-v4.1-flash-eco": "deepseek-v4.1-flash-1214",
    "kimi-k3.2-flash-eco": "kimi-k3.2-flash",
}
MODEL_NAMES = {
    "deepseek-v4.1-flash-eco": "DeepSeek V4.1 Flash Eco",
    "kimi-k3.2-flash-eco": "Kimi K3.2 Flash Eco",
}
AA_COST_ESTIMATES = {}


def load(model_id: str, refresh: bool) -> dict:
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, model_id.replace("/", "_") + ".json")
    if refresh or not os.path.exists(path):
        request = urllib.request.Request(
            PRIORS_API,
            data=json.dumps({"model": model_id}).encode(),
            headers={"content-type": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=120) as response:
            body = response.read()
        resolved = json.loads(body)["model"]["id"]
        if resolved != model_id:
            raise RuntimeError(f"priors resolved {model_id} to {resolved}")
        with open(path, "wb") as f:
            f.write(body)
    with open(path) as f:
        return json.load(f)


def aa_values(d: dict, index_id: str) -> dict[str, tuple[float, float]]:
    values: dict[str, tuple[float, float]] = {}
    aliases = EFFORT_ALIASES.get(d["model"]["id"], {})
    for e in d.get("efforts", []):
        vals = {x["benchmarkId"]: x for x in e["measurements"]}
        index = vals.get(index_id)
        if not index:
            continue
        idx = index.get("value")
        cost = index.get("costUsd")
        effort = aliases.get(e["effort"], e["effort"])
        if cost is None:
            cost = (vals.get(COST_ID) or {}).get("value")
        if cost is None and index_id == INDEX_ID:
            cost = AA_COST_ESTIMATES.get((d["model"]["id"], effort))
        if idx is not None and cost:
            values.setdefault(effort, (idx, cost))
    return values


def bridge_factors(
    model_ids: list[str], data: dict[str, dict]
) -> tuple[dict[str, float], float, dict[str, float], float]:
    index_ratios: dict[str, list[float]] = {}
    cost_ratios: dict[str, list[float]] = {}
    for model_id in model_ids:
        measured = aa_values(data[model_id], INDEX_ID)
        old = aa_values(data[model_id], OLD_INDEX_ID)
        for effort, (idx, cost) in measured.items():
            if effort not in old:
                continue
            old_idx, old_cost = old[effort]
            index_ratios.setdefault(effort, []).append(idx / old_idx)
            cost_ratios.setdefault(effort, []).append(cost / old_cost)
    all_index = [ratio for ratios in index_ratios.values() for ratio in ratios]
    all_cost = [ratio for ratios in cost_ratios.values() for ratio in ratios]
    return (
        {
            effort: statistics.median(ratios)
            for effort, ratios in index_ratios.items()
            if len(ratios) >= MIN_BRIDGE_MODELS
        },
        statistics.median(all_index),
        {
            effort: statistics.median(ratios)
            for effort, ratios in cost_ratios.items()
            if len(ratios) >= MIN_BRIDGE_MODELS
        },
        statistics.median(all_cost),
    )


def aa_v51_values(
    d: dict,
    index_bridge: dict[str, float],
    index_default: float,
    cost_bridge: dict[str, float],
    cost_default: float,
) -> dict[str, dict]:
    measured = aa_values(d, INDEX_ID)
    old = aa_values(d, OLD_INDEX_ID)
    shared = measured.keys() & old.keys()

    def bridge(position: int, typical: float) -> float:
        if not shared:
            return typical
        own = geometric_mean(
            [(1.0, measured[e][position] / old[e][position]) for e in sorted(shared)]
        )
        return geometric_mean([(1.0, typical), (1.0, own)])

    values = {
        effort: {
            "index": idx,
            "cost": cost,
            "estimated": cost == AA_COST_ESTIMATES.get((d["model"]["id"], effort)),
        }
        for effort, (idx, cost) in measured.items()
    }
    for effort, (idx, cost) in old.items():
        if effort in values:
            continue
        values[effort] = {
            "index": idx * bridge(0, index_bridge.get(effort, index_default)),
            "cost": cost * bridge(1, cost_bridge.get(effort, cost_default)),
            "estimated": True,
        }
    return values


def measured_costs(
    model_id: str, d: dict, aa: dict[str, dict]
) -> dict[str, dict[str, float]]:
    costs: dict[str, dict[str, float]] = {
        "aa": {effort: value["cost"] for effort, value in aa.items()},
        "terminal_bench": {},
        "frontiercode": {},
        "arena": {
            effort: cost
            for (mid, effort), (_, cost) in ARENA_LEADERBOARD.items()
            if mid == model_id and cost is not None
        },
    }
    for e in d.get("efforts", []):
        vals = {x["benchmarkId"]: x for x in e["measurements"]}
        for name, benchmark in (
            ("terminal_bench", TERMINAL_BENCH_ID),
            ("frontiercode", FRONTIERCODE_ID),
        ):
            if cost := vals.get(benchmark, {}).get("costUsd"):
                costs[name].setdefault(e["effort"], cost)
    return costs


def geometric_mean(points: list[tuple[float, float]]) -> float:
    weight = sum(w for w, _ in points)
    return math.exp(sum(w * math.log(v) for w, v in points) / weight)


def effort_distance(first: str, second: str) -> int:
    return abs(EFFORT_ORDER.index(first) - EFFORT_ORDER.index(second))


def keep_cost_order(
    values: dict[str, float], aa_costs: dict[str, float]
) -> dict[str, float]:
    groups: list[tuple[list[str], float]] = []
    for effort in sorted(values, key=aa_costs.__getitem__):
        group, value = [effort], values[effort]
        while (
            groups
            and aa_costs[groups[-1][0][-1]] * groups[-1][1] > aa_costs[group[0]] * value
        ):
            group = groups.pop()[0] + group
            value = geometric_mean([(1.0, values[e]) for e in group])
        groups.append((group, value))
    return {effort: value for group, value in groups for effort in group}


def cost_factors(
    model_ids: list[str], data: dict[str, dict], aa_tables: dict[str, dict[str, dict]]
) -> tuple[dict[tuple[str, str], dict], dict[str, float]]:
    costs = {mid: measured_costs(mid, data[mid], aa_tables[mid]) for mid in model_ids}
    ratios: dict[str, dict[str, dict[str, float]]] = {
        name: {
            mid: {
                effort: cost / c["aa"][effort]
                for effort, cost in c[name].items()
                if effort in c["aa"]
            }
            for mid, c in costs.items()
        }
        for name in SOURCE_WEIGHTS
    }
    scale = {
        name: statistics.median(v for r in by_model.values() for v in r.values())
        for name, by_model in ratios.items()
    }
    factors: dict[tuple[str, str], dict] = {}
    for mid, c in costs.items():
        points: dict[str, list[tuple[float, float]]] = {}
        for effort in c["aa"]:
            for name, weight in SOURCE_WEIGHTS.items():
                if measured := ratios[name][mid]:
                    nearest = min(
                        measured,
                        key=lambda e: (
                            effort_distance(e, effort),
                            EFFORT_ORDER.index(e),
                        ),
                    )
                    fade = EFFORT_FADE ** effort_distance(nearest, effort)
                    points.setdefault(effort, []).append(
                        (weight * fade, measured[nearest] / scale[name])
                    )
        blended = {
            effort: geometric_mean([*p, (AA_WEIGHT, 1.0)])
            for effort, p in points.items()
        }
        for effort, value in keep_cost_order(blended, c["aa"]).items():
            values = [value, 1.0, *(v for _, v in points[effort])]
            factors[mid, effort] = {
                "value": value,
                "sources": 1 + sum(effort in r[mid] for r in ratios.values()),
                "low": min(values),
                "high": max(values),
            }
    fallback = {
        mid: geometric_mean(
            [(1.0, f["value"]) for (m, _), f in factors.items() if m == mid]
        )
        if any(m == mid for m, _ in factors)
        else 1.0
        for mid in model_ids
    }
    return factors, fallback


def rows_for(
    model_id: str,
    plan: str,
    fee: float,
    allowance: float,
    note: str,
    factors: dict[tuple[str, str], dict],
    fallback: dict[str, float],
    d: dict,
    aa: dict[str, dict],
) -> list[dict]:
    source_id = BENCHMARK_IDS.get(model_id, model_id)
    m = d["model"]
    proxy_id = PROXY_BENCHMARKS.get(source_id)
    arena = {
        e["effort"]: x["value"]
        for e in d.get("efforts", [])
        for x in e["measurements"]
        if x["benchmarkId"] == ARENA_ID
    }
    vals_scores = {
        e["effort"]: x["value"]
        for e in d.get("efforts", [])
        for x in e["measurements"]
        if x["benchmarkId"] == VALS_ID
    }

    def row(
        effort: str,
        variant: str,
        idx: float | None,
        aa_cost: float,
        estimated: bool = False,
    ) -> dict:
        deepseek_rate = None
        if model_id.startswith("deepseek"):
            deepseek_rate = (
                1.0 if plan in DEEPSEEK_FLAT_PEAK_PLANS else DEEPSEEK_PRICE_RATE
            )
            aa_cost *= deepseek_rate
        factor = factors.get((source_id, effort))
        if factor:
            cpt = aa_cost * factor["value"]
            basis = "blend"
        else:
            cpt = aa_cost * fallback[source_id]
            basis = "scaled" if fallback[source_id] != 1.0 else "aa"
        tasks = allowance / cpt
        arena_entry = ARENA_LEADERBOARD.get((source_id, effort), (None, None))
        if arena_entry[1] is not None and deepseek_rate is not None:
            arena_entry = (
                arena_entry[0],
                round(arena_entry[1] * deepseek_rate, 4),
            )
        source_fields = {}
        for name, table in ALLOWANCE_SOURCES.items():
            if plan in VENDOR_PLANS:
                entry = (allowance, note, note.startswith("estimate:"))
            else:
                entry = table.get((model_id, plan))
            source_fields[f"allowance_{name}"] = entry[0] if entry else None
            source_fields[f"note_{name}"] = entry[1] if entry else ""
            source_fields[f"estimated_{name}"] = entry[2] if entry else False
        return {
            "plan": plan,
            "fee_usd": fee,
            "allowance_usd": allowance,
            "allowance_note": note,
            **source_fields,
            "model": MODEL_NAMES.get(model_id, m["name"]),
            "model_id": model_id,
            "effort": effort,
            "variant": (
                variant := f"{variant}~{model_id}" if source_id != model_id else variant
            ),
            "key": f"{plan} {variant}",
            "is_estimated": estimated or idx is None,
            "is_usage_estimated": note.startswith("estimate:"),
            "index": None if idx is None else round(idx, 1),
            "agent_arena": arena_entry[0],
            "arena_points": None if effort not in arena else round(arena[effort], 1),
            "arena_cost": arena_entry[1],
            "vals_index": None
            if effort not in vals_scores
            else round(vals_scores[effort], 2),
            "cost_per_task": round(cpt, 8),
            "cost_aa": round(aa_cost, 8),
            "cost_basis": basis,
            "cost_sources": factor["sources"] if factor else 1,
            "cost_low": round(aa_cost * factor["low"], 8) if factor else None,
            "cost_high": round(aa_cost * factor["high"], 8) if factor else None,
            "tasks_per_month": round(tasks, 2),
            "tasks_per_fee_usd": round(tasks / fee, 1),
            "tasks_per_week": round(tasks / WEEKS_PER_MONTH, 1),
            "tasks_per_week_max": round(tasks * share, 1)
            if (share := MAX_WEEK_SHARE.get(plan))
            else None,
            "max_week_share": MAX_WEEK_SHARE.get(plan),
            "open_weights": bool(m.get("openWeights")),
            "released": m.get("released", ""),
        }

    aliases = EFFORT_ALIASES.get(source_id, {})
    variants: dict[str, str] = {}
    measured_variants: dict[str, str] = {}
    proxy_cost: dict[str, float] = {}
    for e in d.get("efforts", []):
        raw_effort = e["effort"]
        effort = aliases.get(raw_effort, raw_effort)
        if effort == raw_effort:
            variants.setdefault(effort, e["variantId"])
        vals = {x["benchmarkId"]: x for x in e["measurements"]}
        index = vals.get(INDEX_ID) or vals.get(OLD_INDEX_ID)
        if (
            effort == raw_effort
            and index
            and index.get("value") is not None
            and (index.get("costUsd") or (vals.get(COST_ID) or {}).get("value"))
        ):
            measured_variants.setdefault(effort, e["variantId"])
        if proxy := vals.get(proxy_id, {}).get("costUsd"):
            proxy_cost.setdefault(effort, proxy)

    out = []
    measured_cost: dict[str, float] = {}
    for effort, value in aa.items():
        variant = measured_variants.get(
            effort, variants.get(effort, f"{model_id}@{effort}")
        )
        measured_cost[effort] = value["cost"]
        out.append(
            row(effort, variant, value["index"], value["cost"], value["estimated"])
        )
    if not out:
        raise RuntimeError(f"no {INDEX_ID} with {COST_ID}")

    reference = next((eff for eff in measured_cost if eff in proxy_cost), None)
    if reference is None:
        return out
    scale = measured_cost[reference] / proxy_cost[reference]
    out.extend(
        row(eff, variants.get(eff, f"{model_id}@{eff}"), None, cost * scale, True)
        for eff, cost in proxy_cost.items()
        if eff not in measured_cost
    )
    return out


def main() -> int:
    refresh = "--refresh" in sys.argv
    all_rows: list[dict] = []
    model_ids = sorted({mid for mid, *_ in MODELS})
    benchmark_ids = sorted({BENCHMARK_IDS.get(mid, mid) for mid in model_ids})
    data = {}
    failures = []
    for mid in benchmark_ids:
        try:
            data[mid] = load(mid, refresh)
        except (KeyError, OSError, RuntimeError, ValueError) as e:
            failures.append(f"{mid}: {e}")
    if failures:
        print("nothing written, failed to load:", *failures, sep="\n", file=sys.stderr)
        return 1

    index_bridge, index_default, cost_bridge, cost_default = bridge_factors(
        benchmark_ids, data
    )
    aa_tables = {
        mid: aa_v51_values(
            data[mid], index_bridge, index_default, cost_bridge, cost_default
        )
        for mid in benchmark_ids
    }
    factors, fallback = cost_factors(benchmark_ids, data, aa_tables)
    for mid, *plan in MODELS:
        source_id = BENCHMARK_IDS.get(mid, mid)
        try:
            all_rows.extend(
                rows_for(
                    mid, *plan, factors, fallback, data[source_id], aa_tables[source_id]
                )
            )
        except RuntimeError as e:
            print(f"nothing written, {mid}: {e}", file=sys.stderr)
            return 1

    all_rows.sort(key=lambda r: -r["tasks_per_month"])

    if len({r["key"] for r in all_rows}) != len(all_rows):
        print("duplicate plan and variant rows", file=sys.stderr)
        return 1

    with open(OUT, "w") as f:
        json.dump(
            {"rows": all_rows, "updated": datetime.date.today().isoformat()},
            f,
            separators=(",", ":"),
        )
    print(f"{len(all_rows)} rows -> {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
