"""Collects every scenario of every .feature file under e2e/features.

Nothing to change here when adding tests: drop a new .feature file into features/
and put any new step definitions in steps/<area>_steps.py.
"""
from pytest_bdd import scenarios

scenarios(".")
